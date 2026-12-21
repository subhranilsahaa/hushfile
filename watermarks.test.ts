import { test, expect } from "vitest";
import { PDFDocument, PDFName, PDFHexString } from "pdf-lib";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import { handle, raw } from "./engine";
test("Word removes hidden watermark property but preserves header and linked fields", async () => {
	const header = strToU8("<header>Visible Watermark</header>");
	const parts = {
		"[Content_Types].xml": strToU8("<Types/>"),
		"word/document.xml": strToU8("<body>Visible</body>"),
		"word/header1.xml": header,
		"docProps/custom.xml": strToU8(
			'<Properties><property name="InvisibleWatermark">HiddenID</property></Properties>',
		),
	};
	for (const linked of [false, true]) {
		if (linked)
			parts["word/document.xml"] = strToU8(
				"<body><instrText>DOCPROPERTY InvisibleWatermark</instrText></body>",
			);
		const result = await handle(zipSync(parts), true);
		const files = unzipSync(result.out ?? new Uint8Array());
		expect(strFromU8(files["docProps/custom.xml"]).includes("HiddenID")).toBe(
			linked,
		);
		expect(files["word/header1.xml"]).toEqual(header);
	}
});
test("PDF removes hidden annotation, Info and XMP while preserving print-only and visible marks", async () => {
	const doc = await PDFDocument.create(),
		p = doc.addPage(),
		c = doc.context,
		n = PDFName.of;
	doc.setSubject("Invisible watermark ID-42");
	doc.catalog.set(
		n("Metadata"),
		c.register(
			c.stream("<Watermark>secret-xmp</Watermark>", {
				Type: "Metadata",
				Subtype: "XML",
			}),
		),
	);
	for (const flags of [2, 0, 36])
		p.node.addAnnot(
			c.register(
				c.obj({
					Type: "Annot",
					Subtype: "Watermark",
					F: flags,
					Rect: [0, 0, 20, 20],
					Contents: PDFHexString.fromText("marker" + flags),
				}),
			),
		);
	const b = await doc.save();
	for (const enabled of [false, true]) {
		const result = await handle(b, true, false, enabled);
		expect(result.out).toBeDefined();
		const out = result.out ?? new Uint8Array();
		const read = await PDFDocument.load(out, { updateMetadata: false });
		expect(read.getPage(0).node.Annots()?.size()).toBe(enabled ? 2 : 3);
		expect(read.getSubject()).toBe(
			enabled ? undefined : "Invisible watermark ID-42",
		);
		expect(raw(out).includes("secret-xmp")).toBe(!enabled);
		expect(
			result.notes.filter(
				(n) =>
					n[0].startsWith("Hidden watermark") &&
					n[2] === (enabled ? "Removed" : "Retained"),
			),
		).toHaveLength(3);
	}
});
