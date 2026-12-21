import {
	PDFArray,
	PDFDocument,
	PDFName,
	PDFNumber,
	PDFRawStream,
	PDFRef,
} from "pdf-lib";
import { strFromU8, strToU8, zlibSync } from "fflate";
import { clearLowBits, limit, inflate } from "./pixels";

// Parse complete tokens so operator-like words inside PDF strings never change.
export function normalizeText(bytes: Uint8Array) {
	const s = strFromU8(bytes, true);
	const tokens =
		/\s+|%[^\r\n]*|\/[^\s()[\]<>{}/%]*|<[\da-fA-F\s]*>|\((?:\\[\s\S]|[^()\\])*\)|\[|\]|[^\s()[\]<>{}/%]+/gy;
	let cursor = 0,
		inText = false,
		previous = "",
		prevAt = 0,
		anchor = 0,
		output = "",
		changes = 0;
	let array: number[] | null = null,
		pending: number[] | null = null;
	function replace(at: number, end: number, value: string) {
		output += s.slice(anchor, at) + value;
		anchor = end;
		changes++;
	}
	while (cursor < s.length) {
		const start = cursor,
			token = tokens.exec(s)?.[0];
		if (!token || token === "BI" || token === "ID" || token === "EI") return;
		cursor = tokens.lastIndex;
		if (/^[\s%]/.test(token)) continue;
		const number = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
		if (token === "BT") inText = true;
		if (token === "ET") inText = false;
		if (inText) {
			if (token === "[") {
				if (array) return;
				array = [];
			} else if (token === "]") {
				pending = array;
				array = null;
			} else if (array) {
				if (number.test(token) && +token !== 0 && Math.abs(+token) <= 5)
					array.push(start, cursor);
			} else if (token === "TJ" && previous === "]" && pending) {
				for (let i = 0; i < pending.length; i += 2)
					replace(pending[i], pending[i + 1], "0");
			} else if (number.test(previous)) {
				const v = Number(previous);
				if (
					(token === "Tw" || token === "Tc" || token === "Ts") &&
					v !== 0 &&
					Math.abs(v) <= 0.1
				)
					replace(prevAt, prevAt + previous.length, "0");
				if (token === "Tz" && v !== 100 && Math.abs(v - 100) <= 1)
					replace(prevAt, prevAt + previous.length, "100");
			}
		}
		previous = token;
		prevAt = start;
	}
	if (array || inText) return;
	return {
		bytes: changes ? strToU8(output + s.slice(anchor), true) : bytes,
		changes,
	};
}
export async function normalizePdf(
	input: Uint8Array,
	note: (where: string, count: number | null) => void,
) {
	const doc = await PDFDocument.load(input, {
		updateMetadata: false,
		throwOnInvalidObject: true,
	});
	const n = PDFName.of,
		context = doc.context,
		contents = new Set<PDFRef>();
	for (const page of doc.getPages()) {
		const dict = page.node,
			ref = dict.get(n("Contents")),
			value = dict.lookup(n("Contents"));
		if (value instanceof PDFArray) {
			for (const item of value.asArray())
				if (item instanceof PDFRef) contents.add(item);
		} else if (ref instanceof PDFRef) contents.add(ref);
	}
	let modified = false;
	for (const [ref, stream] of context.enumerateIndirectObjects()) {
		if (!(stream instanceof PDFRawStream)) continue;
		const dict = stream.dict;
		const isImage = dict.lookup(n("Subtype")) === n("Image");
		if (!isImage && !contents.has(ref)) continue;
		const label =
			"PDF object " +
			ref.objectNumber +
			(isImage ? " · color samples" : " · small type adjustments");
		const filter = dict.lookup(n("Filter"));
		if (
			dict.has(n("DecodeParms")) ||
			dict.has(n("F")) ||
			(filter && filter !== n("FlateDecode"))
		) {
			note(label, null);
			continue;
		}
		let size = 4000000,
			channels = 0;
		if (isImage) {
			const num = (key: string) =>
				dict.lookupMaybe(n(key), PDFNumber)?.asNumber() ?? 0;
			const cs = dict.lookup(n("ColorSpace"));
			channels = cs === n("DeviceRGB") ? 3 : 0;
			size = num("Width") * num("Height") * channels;
			if (
				!channels ||
				num("BitsPerComponent") !== 8 ||
				!Number.isSafeInteger(size) ||
				size <= 0 ||
				size > limit ||
				dict.has(n("Mask")) ||
				dict.has(n("Decode"))
			) {
				note(label, null);
				continue;
			}
		}
		const raw = stream.getContents();
		const decoded = filter ? inflate(raw, size) : new Uint8Array(raw);
		if (decoded.length > size || (isImage && decoded.length !== size))
			throw Error("Unexpected PDF stream length.");
		const result = isImage
			? { changes: clearLowBits(decoded, channels), bytes: decoded }
			: normalizeText(decoded);
		if (!result) {
			note(label, null);
			continue;
		}
		if (!result.changes) continue;
		note(label, result.changes);
		modified = true;
		dict.set(n("Filter"), n("FlateDecode"));
		context.assign(ref, PDFRawStream.of(dict, zlibSync(result.bytes)));
	}
	return modified
		? doc.save({ useObjectStreams: false, updateFieldAppearances: false })
		: input;
}
