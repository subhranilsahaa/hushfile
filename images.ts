import { scrub } from "./exif";
import { raw, stop, type Report, xml } from "./engine";
import { XMLSerializer } from "@xmldom/xmldom";
import { strToU8 } from "fflate";
export function image(b: Uint8Array, log: Report) {
	const s = raw(b),
		png = b[0] === 137 && s.slice(1, 8) === "PNG\r\n\x1a\n",
		jpg = b[0] === 255 && b[1] === 216 && b[2] === 255,
		web = s.startsWith("RIFF") && s.slice(8, 12) === "WEBP";
	if (!png && !jpg && !web) return;
	const d = new DataView(b.buffer, b.byteOffset, b.length),
		out = b.slice();
	let i = png ? 8 : jpg ? 2 : 12,
		j = i,
		end = false,
		pixels = false,
		flags = 0;
	while (i < b.length) {
		let key = "",
			len = 0;
		if (jpg) {
			if (b[i] !== 255) stop("Invalid JPEG");
			const id = b[i + 1];
			if (id === 218) {
				if (b.at(-2) !== 255 || b.at(-1) !== 217) stop("Incomplete JPEG");
				out.set(b.subarray(i), j);
				j += b.length - i;
				end = pixels = true;
				break;
			}
			key =
				(
					{ 225: "EXIF/XMP", 237: "IPTC", 254: "Comment" } as Record<
						number,
						string
					>
				)[id] ?? "";
			len = d.getUint16(i + 2) + 2;
		} else if (png) {
			key = s.slice(i + 4, i + 8);
			len = d.getUint32(i) + 12;
			pixels ||= key === "IDAT";
			end = key === "IEND";
		} else {
			key = s.slice(i, i + 4);
			len = d.getUint32(i + 4, true) + 8;
			len += len % 2;
			pixels ||= /^VP8[ L]$/.test(key);
			end = i + len === b.length;
		}
		if (i + len > b.length || len < 4) stop("Broken image segment");
		const chunk = s.slice(i, i + len);
		let drop = false;
		if (
			[
				"EXIF/XMP",
				"IPTC",
				"Comment",
				"EXIF",
				"XMP ",
				"tEXt",
				"iTXt",
				"zTXt",
				"eXIf",
			].includes(key)
		) {
			drop =
				!/watermark|orientation|icc_profile|jumb|photoshop|Exif\x00|colorSpace/i.test(
					chunk,
				) &&
				!["eXIf", "EXIF", "zTXt", "IPTC"].includes(key) &&
				!(key === "iTXt" && chunk[chunk.indexOf("\0", 8) + 1] === "\x01");
			log(
				key,
				drop
					? chunk.slice(0, 2048)
					: "Some fields retained to preserve appearance or ambiguous data",
				!drop,
			);
			if (drop && web) flags |= 4;
		}
		if (!drop) {
			out.set(b.subarray(i, i + len), j);
			if (
				(jpg && key === "EXIF/XMP" && chunk.slice(4, 10) === "Exif\0\0") ||
				key === "EXIF"
			) {
				const offset = jpg ? 10 : chunk.slice(8, 14) === "Exif\0\0" ? 14 : 8;
				if (len > offset + 8)
					out.set(
						scrub(b.subarray(i + offset, i + len - (len % 2)), log),
						j + offset,
					);
			}
			j += len;
		}
		i += len;
	}
	if (!end || !pixels) stop("Incomplete image");
	if (web) {
		new DataView(out.buffer).setUint32(4, j - 8, true);
		if (s.slice(12, 16) === "VP8X") out[20] &= ~flags;
	}
	return out.slice(0, j);
}
export function svg(b: Uint8Array, log: Report) {
	const d = xml(b);
	if (
		d.documentElement?.localName !== "svg" ||
		/<(?:\w+:)?(?:script|foreignObject|audio|video)\b|\son\w+\s*=|javascript:/i.test(
			raw(b),
		)
	)
		stop("Unsupported or active XML");
	for (const el of Array.from(d.getElementsByTagNameNS("*", "metadata"))) {
		const v = el.toString(),
			keep = /watermark|\bid=/i.test(v);
		log("SVG metadata", v, keep);
		if (!keep) el.parentNode?.removeChild(el);
	}
	return strToU8(new XMLSerializer().serializeToString(d));
}
