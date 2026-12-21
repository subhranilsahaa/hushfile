import { XMLSerializer } from "@xmldom/xmldom";
import { strToU8, zipSync } from "fflate";
import { unpack, xml, raw } from "./engine";
import { normalizePNG } from "./pixels";
import { normalizePdf } from "./pdfPatterns";

function normalizeRuns(bytes: Uint8Array) {
	const doc = xml(bytes);
	const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
	let count = 0;
	for (const run of Array.from(doc.getElementsByTagNameNS(ns, "r"))) {
		if (run.getElementsByTagNameNS(ns, "t").length === 0) continue;
		for (const props of Array.from(run.getElementsByTagNameNS(ns, "rPr"))) {
			if (props.parentNode !== run) continue;
			for (const prop of Array.from(props.childNodes)) {
				if (prop.nodeType !== 1) continue;
				const e = prop as import("@xmldom/xmldom").Element;
				if (e.namespaceURI !== ns) continue;
				const key = e.localName ?? "",
					value = e.getAttributeNS(ns, "val") ?? "";
				if (!/^-?\d+$/.test(value)) continue;
				const base = key === "w" ? 100 : 0;
				if (
					!["spacing", "position", "w"].includes(key) ||
					+value === base ||
					Math.abs(+value - base) > (key === "spacing" ? 2 : 1)
				)
					continue;
				e.setAttributeNS(
					ns,
					e.getAttributeNodeNS(ns, "val")?.name ?? "w:val",
					String(base),
				);
				count++;
			}
		}
		for (const t of Array.from(run.getElementsByTagNameNS(ns, "t"))) {
			if (
				t.parentNode !== run ||
				t.childNodes.length !== 1 ||
				t.firstChild?.nodeType !== 3
			)
				continue;
			const text = t.textContent ?? "";
			const next = text
				.replace(/(?<=[A-Za-z0-9])[\u200B\uFEFF]+(?=[A-Za-z0-9])/g, "")
				.replace(/(?<=[A-Za-z0-9])[\u2002-\u200A\u205F](?=[A-Za-z0-9])/g, " ");
			if (next !== text) {
				t.textContent = next;
				count++;
			}
		}
	}
	return {
		bytes: count ? strToU8(new XMLSerializer().serializeToString(doc)) : bytes,
		count,
	};
}

export async function normalizePatterns(input: Uint8Array, notes: string[][]) {
	async function pass(b: Uint8Array, verify: boolean) {
		let total = 0;
		function note(label: string, count: number | null) {
			if (count === null) {
				if (!verify)
					notes.push([
						label,
						"Unsupported encoding. This part was left intact.",
						"Retained",
					]);
				return;
			}
			if (count === 0) return;
			if (verify) throw Error("Content cleanup verification failed.");
			total += count;
			notes.push([
				label,
				String(count) +
					" changes. Normal formatting and colors can also match.",
				"Normalized",
			]);
		}
		function png(data: Uint8Array, label: string) {
			const result = normalizePNG(data);
			note(label, result?.changed ?? null);
			return result?.bytes ?? data;
		}
		let out = b;
		if (raw(b.subarray(0, 5)) === "%PDF-") out = await normalizePdf(b, note);
		else if (b[0] === 137) out = png(b, "PNG color samples");
		else if (b[0] === 80 && b[1] === 75) {
			const files: Record<string, Uint8Array> = unpack(b);
			if (!files["word/document.xml"])
				throw Error("Content cleanup requires a Word document, PDF or PNG.");
			for (const [path, data] of Object.entries(files)) {
				if (
					/^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(
						path,
					)
				) {
					const result = normalizeRuns(data);
					files[path] = result.bytes;
					note(path + " · type and spacing", result.count);
				} else if (/^word\/media\//.test(path) && data.length) {
					if (data[0] === 137)
						files[path] = png(data, path + " · color samples");
					else note(path, null);
				}
			}
			if (total)
				out = zipSync(files, { level: 4, mtime: new Date(1980, 0, 1) });
		} else throw Error("Unsupported content cleanup format.");
		if (!verify && !total)
			notes.push([
				"Content cleanup",
				"No supported changes applied. Other signals may remain.",
				"Partial",
			]);
		return out;
	}
	const out = await pass(input, false);
	await pass(out, true);
	return out;
}
