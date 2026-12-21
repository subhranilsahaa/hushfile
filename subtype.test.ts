import { test, expect } from "vitest";
import {
	PDFDocument,
	PDFName,
	PDFArray,
	PDFDict,
	PDFString,
	PDFHexString,
} from "pdf-lib";
import { readFileSync } from "node:fs";
import { detachPdfStore } from "./documentCredentials";
test("accept equivalent PDF media type strings only for the matching manifest", async () => {
	const n = PDFName.of;
	for (const value of [
		PDFString.of("application/c2pa"),
		PDFHexString.fromText("application/c2pa"),
		PDFString.of("application/pdf"),
	]) {
		const doc = await PDFDocument.load(readFileSync("fixtures/signed.pdf"), {
			updateMetadata: false,
		});
		const spec = doc.catalog.lookup(n("AF"), PDFArray).lookup(0, PDFDict);
		spec.set(n("Subtype"), value);
		if (value.decodeText() === "application/c2pa") {
			detachPdfStore(doc);
			expect(doc.catalog.has(n("AF"))).toBe(false);
		} else expect(() => detachPdfStore(doc)).toThrow("Unknown associated file");
	}
});
