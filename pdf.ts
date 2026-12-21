import {
	PDFDocument,
	PDFRef,
	PDFDict,
	PDFName,
	PDFNumber,
	PDFHexString,
	PDFString,
	PDFArray,
	PDFStream,
	PDFRawStream,
	decodePDFRawStream,
	type PDFObject,
} from "pdf-lib";
import { detachPdfStore } from "./documentCredentials";
import { guardSignatures, guard, raw, stop, type Report } from "./engine";
export async function pdf(
	b: Uint8Array,
	log: Report,
	remove = false,
	removeMarks = true,
) {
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
			const field = c.lookup(v);
			const value =
				field instanceof PDFHexString || field instanceof PDFString
					? field.decodeText()
					: (field?.toString() ?? "");
			guard(value);
			const marked = /watermark|stegan/i.test(k.decodeText() + value);
			log(
				(marked ? "Hidden watermark · " : "") + "Info / " + k.decodeText(),
				value,
				marked && !removeMarks,
			);
			if (!marked || removeMarks) info.delete(k);
		}
		if (!info.keys().length) delete c.trailerInfo.Info;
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
				const marked = /watermark|stegan/i.test(s.replaceAll("\0", ""));
				log(
					(marked ? "Hidden watermark · " : "") +
						"PDF XMP · PDF/A conformance may change",
					s,
					marked && !removeMarks,
				);
				if (marked && !removeMarks) {
					walk(v);
					continue;
				}
				o.delete(k);
				continue;
			}
			if (["Annots", "URI", "AcroForm", "PieceInfo", "Thumb"].includes(key))
				log("PDF / " + key, "Review for personal details", true);
			walk(v);
		}
	}
	// Inspect all references before dropping any annotation, including signatures.
	walk(c.trailerInfo.Root);
	const n = PDFName.of;
	const detached: PDFDict[] = [];
	for (const [pageIndex, page] of d.getPages().entries()) {
		const annotations = page.node.Annots();
		if (!annotations) continue;
		for (let index = annotations.size() - 1; index >= 0; index--) {
			const annot = annotations.lookup(index);
			if (
				!(annot instanceof PDFDict) ||
				annot.lookup(n("Subtype")) !== n("Watermark")
			)
				continue;
			const flags = annot.lookup(n("F"));
			const hidden = flags instanceof PDFNumber && (flags.asNumber() & 2) !== 0;
			const label = "PDF page " + (pageIndex + 1) + " / Watermark";
			if (!hidden) {
				log(label, "Visible or printable annotation", true);
				continue;
			}
			log(
				"Hidden watermark · " + label,
				"Annotation with the PDF Hidden flag",
				!removeMarks,
			);
			if (removeMarks) {
				annotations.remove(index);
				detached.push(annot);
			}
		}
	}
	seen.clear();
	function retain(o?: PDFObject): void {
		if (!o || seen.has(o)) return;
		seen.add(o);
		if (o instanceof PDFRef) retain(c.lookup(o));
		else if (o instanceof PDFStream) retain(o.dict);
		else if (o instanceof PDFArray) o.asArray().forEach(retain);
		else if (o instanceof PDFDict) o.entries().forEach(([, v]) => retain(v));
	}
	retain(c.trailerInfo.Root);
	retain(c.trailerInfo.Info);
	if (detached.some((a) => seen.has(a)))
		stop(
			"Hidden watermark is referenced elsewhere. Keep it to preserve the document.",
		);
	for (const [ref] of c.enumerateIndirectObjects())
		if (!seen.has(ref)) c.delete(ref);
	return d.save({
		useObjectStreams: false,
		updateFieldAppearances: false,
		addDefaultPage: false,
	});
}
