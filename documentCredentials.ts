import {
	PDFName,
	PDFString,
	PDFHexString,
	PDFArray,
	PDFDict,
	PDFRawStream,
	decodePDFRawStream,
	type PDFDocument,
} from "pdf-lib";
import { strToU8, zipSync } from "fflate";
import { XMLSerializer } from "@xmldom/xmldom";
import { requireStore } from "./credentials";
import { guard, raw, stop, xml, unpack } from "./engine";

export const wordMime =
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const store = "META-INF/content_credential.c2pa";
export function isWord(b: Uint8Array) {
	const entries = unpack(b);
	return !!entries["word/document.xml"] && !!entries["[Content_Types].xml"];
}

export function removeWordStore(b: Uint8Array) {
	const files = unpack(b);
	const types = "[Content_Types].xml";
	if (!files[store] || !files[types] || !files["word/document.xml"])
		stop("Unsupported Word credential layout.");
	requireStore(files[store]);
	const d = xml(files[types]);
	const parts = Array.from(d.getElementsByTagNameNS("*", "Override")).filter(
		(x) =>
			x.getAttribute("PartName") === "/" + store &&
			x.getAttribute("ContentType") === "application/c2pa",
	);
	if (parts.length !== 1 || parts[0].parentNode !== d.documentElement)
		stop("Ambiguous Word manifest reference.");
	d.documentElement?.removeChild(parts[0]);
	files[types] = strToU8(new XMLSerializer().serializeToString(d));
	delete files[store];
	for (const [key, value] of Object.entries(files)) {
		const text = raw(value);
		guard(key + " " + text);
		if (/content_credential|\/digital-signature|\/signatureorigin/i.test(text))
			stop("Additional credential reference or signature found.");
	}
	return zipSync(files, { level: 4, mtime: new Date(1980, 0, 1) });
}

// Accept only one catalog manifest with a matching, flat name tree.
// Leave the store objects for the normal reachability pass to discard.
export function detachPdfStore(d: PDFDocument) {
	const n = PDFName.of,
		cat = d.catalog;
	const af = cat.lookup(n("AF"));
	if (!(af instanceof PDFArray) || af.size() !== 1)
		stop("Expected one associated credential file.");
	const spec = af.lookup(0);
	const subtype =
		spec instanceof PDFDict ? spec.lookup(n("Subtype")) : undefined;
	const isManifest =
		subtype === n("application/c2pa") ||
		((subtype instanceof PDFString || subtype instanceof PDFHexString) &&
			subtype.decodeText() === "application/c2pa");
	if (
		!(spec instanceof PDFDict) ||
		spec.lookup(n("AFRelationship")) !== n("C2PA_Manifest") ||
		!isManifest
	)
		stop("Unknown associated file. Cannot safely remove.");
	const ef = spec.lookup(n("EF"));
	if (
		!(ef instanceof PDFDict) ||
		ef.keys().some((k) => k !== n("F") && k !== n("UF"))
	)
		stop("Ambiguous embedded files.");
	const stream = ef.lookup(n("F"));
	if (
		!(stream instanceof PDFRawStream) ||
		(ef.has(n("UF")) && ef.lookup(n("UF")) !== stream)
	)
		stop("Missing or conflicting PDF manifest streams.");
	requireStore(decodePDFRawStream(stream).decode());
	const names = cat.lookup(n("Names"));
	if (!(names instanceof PDFDict)) stop("Missing PDF name tree.");
	const tree = names.lookup(n("EmbeddedFiles"));
	if (!(tree instanceof PDFDict) || tree.has(n("Kids")))
		stop("Unsupported PDF attachment tree.");
	const entries = tree.lookup(n("Names"));
	if (
		!(entries instanceof PDFArray) ||
		entries.size() !== 2 ||
		entries.lookup(1) !== spec
	)
		stop("Other attachments or conflicting manifest references found.");
	names.delete(n("EmbeddedFiles"));
	if (!names.keys().length) cat.delete(n("Names"));
	cat.delete(n("AF"));
}
