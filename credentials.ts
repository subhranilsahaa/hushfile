import { guard, raw, stop, xml } from "./engine";
import { strToU8 } from "fflate";
export function requireStore(b: Uint8Array) {
	const view = new DataView(b.buffer, b.byteOffset, b.length);
	if (
		b.length < 38 ||
		view.getUint32(0) !== b.length ||
		raw(b.subarray(4, 8)) !== "jumb" ||
		raw(b.subarray(12, 20)) !== "jumdc2pa"
	)
		stop("Unrecognized or fragmented credential store.");
}
export function withoutStore(input: Uint8Array, mime: string) {
	const b = new Uint8Array(input),
		s = raw(b);
	if (mime === "image/svg+xml") {
		const d = xml(b),
			nodes = d.getElementsByTagNameNS("http://c2pa.org/manifest", "manifest");
		const el = nodes.item(0);
		if (
			!el ||
			nodes.length !== 1 ||
			el.parentNode?.nodeName !== "metadata" ||
			el.attributes.length ||
			el.nodeName !== "c2pa:manifest" ||
			el.childNodes.length !== 1
		)
			stop("Ambiguous SVG credentials.");
		const text = new TextDecoder("utf-8", { fatal: true }).decode(b);
		const value = el.textContent ?? "";
		requireStore(Uint8Array.from(atob(value), (x) => x.charCodeAt(0)));
		const tag = "<c2pa:manifest>" + value + "</c2pa:manifest>";
		if (text.split(tag).length !== 2 || text.split("c2pa:").length !== 3)
			stop("Unsupported SVG manifest layout.");
		const out = strToU8(
			text
				.replace(tag, "")
				.replace(/\s+xmlns:c2pa=(["'])http:\/\/c2pa.org\/manifest\1/, ""),
		);
		guard(raw(out));
		xml(out);
		return out;
	}
	const d = new DataView(b.buffer),
		jpg = mime === "image/jpeg",
		png = mime === "image/png";
	if (!jpg && !png && mime !== "image/webp")
		stop("Unsupported credential container.");
	let i = jpg ? 2 : png ? 8 : 12,
		start = -1,
		end = 0;
	if (!jpg && !png && d.getUint32(4, true) + 8 !== b.length)
		stop("Malformed WebP.");
	while (i < b.length) {
		let offset = 8,
			len: number,
			match = false,
			size: number;
		if (jpg) {
			if (b[i] !== 255) stop("Malformed JPEG.");
			if (b[i + 1] === 218) break;
			len = d.getUint16(i + 2) + 2;
			offset = 12;
			size = len - offset;
			if (b[i + 1] === 235) {
				if (s.slice(i + 4, i + 6) !== "JP" || d.getUint32(i + 8) !== 1)
					stop("Multiple or unsupported JPEG boxes.");
				match = true;
			}
		} else {
			size = d.getUint32(i + (png ? 0 : 4), !png);
			len = size + (png ? 12 : 8 + (size % 2));
			const key = s.slice(i + (png ? 4 : 0), i + (png ? 8 : 4));
			if (key === "dSIG") stop("Other digital signature detected.");
			match = key === (png ? "caBX" : "C2PA");
		}
		if (len < 4 || i + len > b.length) stop("Invalid image length.");
		if (match) {
			if (start >= 0) stop("Multiple credential stores.");
			requireStore(b.subarray(i + offset, i + offset + size));
			start = i;
			end = i + len;
		}
		i += len;
	}
	if (start < 0) stop("Cannot isolate embedded credentials.");
	b.copyWithin(start, end);
	const out = b.slice(0, b.length - (end - start));

	if (!jpg && !png) new DataView(out.buffer).setUint32(4, out.length - 8, true);
	guard(raw(out));
	return out;
}
