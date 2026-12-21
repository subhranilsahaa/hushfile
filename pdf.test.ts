import { PDFDocument, PDFName } from "pdf-lib";
import { test, expect } from "vitest";
import { handle, raw } from "./engine";
test("PDF rewrite", async () => {
	const d = await PDFDocument.create();
	d.setAuthor("AI42");
	d.setProducer("Generator42");
	d.addPage().drawText("AI42");
	d.context.register(d.context.obj({ OldSource: PDFName.of("stale42") }));
	const result = await handle(await d.save(), true);
	const b = result.out ?? new Uint8Array();
	expect(raw(b)).not.toMatch(/stale42|Producer|CreationDate|Author/);
	expect(
		(await PDFDocument.load(b, { updateMetadata: false })).getPageCount(),
	).toBe(1);
});
