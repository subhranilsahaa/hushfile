import {
	PDFDocument,
	PDFRef,
	PDFDict,
	PDFArray,
	PDFStream,
	PDFRawStream,
	decodePDFRawStream,
	type PDFObject,
} from "pdf-lib";
import { detachPdfStore } from "./documentCredentials";
import { guardSignatures, guard, raw, stop, type Report } from "./engine";
export async function pdf(b: Uint8Array, log: Report, remove = false) {
	guardSignatures(raw(b));
	const d = await PDFDocument.load(b, {
		updateMetadata: false,
		throwOnInvalidObject: true,
	});
	const c = d.context;
	if (remove) detachPdfStore(d);
	if (!d.getPageCount()) stop("Empty PDF");
	if ((raw(b).match(/%%EOF/g)?.length ?? 0) > 1)
		log("Previous PDF revisions", "Rebuilt from current objects");
	const info = c.lookup(c.trailerInfo.Info);
	if (info instanceof PDFDict) {
		for (const [k, v] of info.entries()) {
			const value = c.lookup(v)?.toString() ?? "";
			guard(value);
			if (/watermark/i.test(k + value))
				stop("Potential watermark in PDF properties");
			log("Info / " + k.decodeText(), value);
		}
		delete c.trailerInfo.Info;
	}
	const seen = new Set<PDFObject>();
	function walk(o?: PDFObject): void {
		if (!o || seen.has(o)) return;
		seen.add(o);
		if (o instanceof PDFRef) {
			walk(c.lookup(o));
			return;
		}
		if (o instanceof PDFStream) {
			walk(o.dict);
			return;
		}
		if (o instanceof PDFArray) {
			o.asArray().forEach(walk);
			return;
		}
		if (!(o instanceof PDFDict)) return;
		for (const [k, v] of o.entries()) {
			const key = k.decodeText();
			guard(key);
			if (
				[
					"ByteRange",
					"DocMDP",
					"Perms",
					"RichMedia",
					"Movie",
					"Sound",
					"EmbeddedFiles",
					"EF",
					"AF",
				].includes(key) ||
				["/Sig", "/Movie", "/Sound", "/RichMedia"].includes(String(v))
			)
				stop("Signature, attachment or media found. Review the original PDF.");
			if (key === "Metadata") {
				const m = c.lookup(v);
				if (!(m instanceof PDFRawStream)) stop("Unknown PDF metadata");
				const s = raw(decodePDFRawStream(m).decode());
				guard(s);
				if (/watermark/i.test(s)) stop("Possible watermark in XMP");
				log("PDF XMP · PDF/A conformance may change", s);
				o.delete(k);
				continue;
			}
			if (["Annots", "URI", "AcroForm", "PieceInfo", "Thumb"].includes(key))
				log("PDF / " + key, "Review for personal details", true);
			walk(v);
		}
	}
	walk(c.trailerInfo.Root);
	for (const [ref] of c.enumerateIndirectObjects())
		if (!seen.has(ref)) c.delete(ref);
	return d.save({
		useObjectStreams: false,
		updateFieldAppearances: false,
		addDefaultPage: false,
	});
}
