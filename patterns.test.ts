import { test, expect } from "vitest";
import sharp from "sharp";
import { Document, Paragraph, Packer, TextRun } from "docx";
import { extractRawText } from "mammoth";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import {
	PDFDocument,
	PDFArray,
	PDFName,
	PDFRawStream,
	decodePDFRawStream,
} from "pdf-lib";
import { handle } from "./engine";
import { normalizeText } from "./pdfPatterns";
async function processFile(input: Uint8Array, patterns = true) {
	const r = await handle(input, true, false, true, patterns);
	if (!r.out) throw Error(JSON.stringify(r.notes));
	return Buffer.from(r.out);
}
async function sample() {
	const data = Buffer.from(
		Array.from({ length: 400 }, (_, i) => (i * 7) % 256),
	);
	return {
		data,
		png: await sharp(data, { raw: { width: 10, height: 10, channels: 4 } })
			.png({ adaptiveFiltering: true })
			.toBuffer(),
	};
}
test("PNG low bits reset without changes to alpha or ordinary cleaning", async () => {
	const { data, png } = await sample();
	const normal = await processFile(png, false);
	expect(await sharp(normal).raw().toBuffer()).toEqual(data);
	const out = await processFile(png);
	const raw = await sharp(out).raw().toBuffer();
	expect(raw).toEqual(data.map((v, i) => (i % 4 === 3 ? v : v & 254)));
	expect(await processFile(out)).toEqual(out);
});
test("Word run spacing and embedded PNG, preserving larger adjustments and paragraph spacing", async () => {
	const { png, data } = await sample();
	const source = await Packer.toBuffer(
		new Document({
			sections: [
				{
					children: [
						new Paragraph({
							spacing: { before: 120 },
							children: [
								new TextRun({
									text: "Hel\u200Blo\u2009world",
									characterSpacing: 1,
								}),
								new TextRun({ text: "!", characterSpacing: 40 }),
							],
						}),
					],
				},
			],
		}),
	);
	const parts = unzipSync(source);
	parts["word/media/pattern.png"] = png;
	const buffer = await processFile(zipSync(parts));
	const out = unzipSync(buffer),
		s = strFromU8(out["word/document.xml"]);
	expect(s).toContain('w:spacing w:val="0"');
	expect(s).toContain('w:spacing w:val="40"');
	expect(s).toContain('w:before="120"');
	expect((await extractRawText({ buffer })).value).toContain("Hello world!");
	expect(await sharp(out["word/media/pattern.png"]).raw().toBuffer()).toEqual(
		data.map((v, i) => (i % 4 === 3 ? v : v & 254)),
	);
});
test("PDF token handling preserves strings, large spacing, graphics and inline images", () => {
	const stream =
		"BT (0.04 Tc) Tj [ (abc) -3 (D) 50 (E) ] TJ 99 Tz 0.03 Tw 0.04 Tc 2 Ts ET 0.01 w";
	expect(
		strFromU8(normalizeText(strToU8(stream))?.bytes ?? new Uint8Array()),
	).toBe(
		"BT (0.04 Tc) Tj [ (abc) 0 (D) 50 (E) ] TJ 100 Tz 0 Tw 0 Tc 2 Ts ET 0.01 w",
	);
	expect(normalizeText(strToU8("BI /W 4 ID BT 0.1 Tc ET EI"))).toBeUndefined();
});
test("PDF page streams and embedded RGB samples", async () => {
	const d = await PDFDocument.create(),
		p = d.addPage(),
		c = d.context,
		n = PDFName.of;
	const font = await d.embedFont("Helvetica");
	const key = p.node.newFontDictionary("Helvetica", font.ref);
	const stream = c.flateStream(
		"BT " + key + " 12 Tf 40 300 Td 0.03 Tc (Hello) Tj ET",
	);
	p.node.set(n("Contents"), c.obj([c.register(stream)]));
	const img = c.flateStream(Uint8Array.of(25, 47, 67), {
		Type: "XObject",
		Subtype: "Image",
		ColorSpace: "DeviceRGB",
		BitsPerComponent: 8,
		Width: 1,
		Height: 1,
	});
	const ref = c.register(img);
	p.node.newXObject("PatternSample", ref);
	const out = await processFile(await d.save());
	const doc = await PDFDocument.load(out);
	const page = doc.getPage(0);
	const contents = page.node
		.lookup(n("Contents"), PDFArray)
		.lookup(0, PDFRawStream);
	expect(strFromU8(decodePDFRawStream(contents).decode())).toContain(
		"0 Tc (Hello) Tj",
	);
	expect(
		Array.from(
			decodePDFRawStream(doc.context.lookup(ref) as PDFRawStream).decode(),
		),
	).toEqual([24, 46, 66]);
});
