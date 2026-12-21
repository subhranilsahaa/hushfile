import { readFileSync } from "node:fs";
import { removeWordStore } from "./documentCredentials";
import { expect, test } from "vitest";
import { Document, Paragraph, Packer } from "docx";
import { extractRawText } from "mammoth";
import { handle, raw } from "./engine";
import { PDFDocument, PDFName } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import { strToU8 as u, unzipSync, zipSync } from "fflate";
import * as XLSX from "xlsx";
import pptxgen from "pptxgenjs";
import * as CFB from "cfb";
const id = "SynthGen Prompt99 account42 https://example.org";
async function clean(bytes: Uint8Array) {
	const r = await handle(bytes, true);
	if (!r.out) throw Error(JSON.stringify(r.notes).slice(-350));
	return Buffer.from(r.out);
}
test("Word independent text", async () => {
	const file = await Packer.toBuffer(
		new Document({
			creator: id,
			sections: [{ children: [new Paragraph(id)] }],
		}),
	);
	const buffer = await clean(file);
	expect(raw(unzipSync(buffer)["docProps/core.xml"])).not.toContain(id);
	expect((await extractRawText({ buffer })).value).toContain(id);
});
test("DOC container inspection only", async () => {
	const doc = CFB.utils.cfb_new();
	CFB.utils.cfb_add(
		doc,
		"WordDocument",
		Buffer.from([236, 165, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
	);
	CFB.utils.cfb_add(doc, "\x05SummaryInformation", Buffer.from(id));
	const r = await handle(CFB.write(doc, { type: "buffer" }), true);
	expect(JSON.stringify(r.notes)).toContain("Fast-save");
	expect(r.out).toBeUndefined();
});
test("PDF independent reader", async () => {
	const d = await PDFDocument.create();
	d.setProducer(id);
	d.addPage().drawText(id);
	const before = await d.save();
	const after = await clean(before);
	const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
	const renders: Buffer[] = [];
	for (const b of [before, after]) {
		const file = await getDocument({
			data: new Uint8Array(b),
			useSystemFonts: true,
		}).promise;
		const page = await file.getPage(1);
		expect(
			(await page.getTextContent()).items
				.map((i) => ("str" in i ? i.str : ""))
				.join(""),
		).toContain(id);
		if (b === after)
			expect(JSON.stringify(await file.getMetadata())).not.toContain(id);
		const viewport = page.getViewport({ scale: 1 }),
			canvas = createCanvas(viewport.width, viewport.height);
		await page.render({
			canvas: canvas as unknown as HTMLCanvasElement,
			viewport,
		}).promise;
		renders.push(canvas.toBuffer("image/png"));
		await file.cleanup();
	}
	expect(renders[0].equals(renders[1])).toBe(true);
});
for (const type of ["jpeg", "png", "webp"] as const)
	test(type + " pixels", async () => {
		const input = sharp({
			create: { width: 35, height: 23, channels: 3, background: "#00bbaa" },
		}).withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/">' + id + "</x:xmpmeta>");
		let b = await input[type]().toBuffer();
		if (type === "png") {
			const text = Buffer.from("tEXtPrompt\0" + id),
				len = Buffer.alloc(4),
				crc = Buffer.alloc(4);
			len.writeUInt32BE(text.length - 4);
			crc.writeUInt32BE(crc32(text));
			b = Buffer.concat([b.subarray(0, -12), len, text, crc, b.subarray(-12)]);
		}
		expect(raw(b)).toContain(id);
		const out = await clean(b);
		expect(raw(out)).not.toContain(id);
		expect(await sharp(out).raw().toBuffer()).toEqual(
			await sharp(b).raw().toBuffer(),
		);
	});
test("JPEG EXIF orientation and personal fields", async () => {
	const b = await sharp({
		create: { width: 12, height: 8, channels: 3, background: "red" },
	})
		.withMetadata({ orientation: 6 })
		.withExifMerge({ IFD0: { Artist: "HiddenArtist" } })
		.jpeg()
		.toBuffer();
	expect(raw(b)).toContain("HiddenArtist");
	const out = await clean(b);
	expect(raw(out)).not.toContain("HiddenArtist");
	expect((await sharp(out).metadata()).orientation).toBe(6);
});
test("xlsx", async () => {
	const book = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[id]]), "Sheet1");
	book.Props = { Author: id };
	const out = await clean(
		XLSX.write(book, { type: "buffer", bookType: "xlsx" }),
	);
	expect(XLSX.read(out).Sheets.Sheet1.A1.v).toBe(id);
	expect(raw(unzipSync(out)["docProps/core.xml"])).not.toContain(id);
});
test("pptx", async () => {
	const p = new pptxgen();
	p.author = id;
	p.addSlide().addText(id);
	const out = unzipSync(
		await clean((await p.write({ outputType: "nodebuffer" })) as Buffer),
	);
	expect(raw(out["docProps/core.xml"])).not.toContain(id);
	expect(raw(out["ppt/slides/slide1.xml"])).toContain(id);
});
for (const t of ["text", "spreadsheet", "presentation", "epub"])
	test(t, async () => {
		const epub = t === "epub",
			k = epub ? "book.opf" : "meta.xml";
		const out = unzipSync(
			await clean(
				zipSync({
					mimetype: u(
						epub
							? "application/epub+zip"
							: "application/vnd.oasis.opendocument." + t,
					),
					"content.xml": u("<body>" + id + "</body>"),
					"META-INF/container.xml": u("<container/>"),
					[k]: u("<metadata><creator>" + id + "</creator></metadata>"),
				}),
			),
		);
		expect(raw(out[k])).not.toContain(id);
		expect(raw(out["content.xml"])).toContain(id);
	});

test("signed PDF page and text survive removal", async () => {
	const before = readFileSync("fixtures/signed.pdf");
	const result = await handle(before, true, true);
	if (!result.out) throw Error(JSON.stringify(result.notes));
	const after = result.out;
	const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
	const renders: Buffer[] = [];
	for (const b of [before, after]) {
		const file = await getDocument({
			data: new Uint8Array(b),
			useSystemFonts: true,
		}).promise;
		const page = await file.getPage(1);
		expect(
			(await page.getTextContent()).items
				.map((i) => ("str" in i ? i.str : ""))
				.join(""),
		).toContain("Visible Hushfile test");
		if (b === after)
			expect(JSON.stringify(await file.getMetadata())).not.toContain(
				"PrivateWriter",
			);
		const viewport = page.getViewport({ scale: 1 }),
			canvas = createCanvas(viewport.width, viewport.height);
		await page.render({
			canvas: canvas as unknown as HTMLCanvasElement,
			viewport,
		}).promise;
		renders.push(canvas.toBuffer("image/png"));
		await file.cleanup();
	}
	expect(renders[0].equals(renders[1])).toBe(true);
});
test("Word credential removal preserves visible text, rejects other signatures", async () => {
	const original = readFileSync("fixtures/signed.docx");
	expect((await handle(original, true)).out).toBeUndefined();
	const buffer = await clean(removeWordStore(original));
	expect((await extractRawText({ buffer })).value).toContain(
		"Visible Hushfile test",
	);
	const files = unzipSync(original);
	files["_xmlsignatures/sig1.xml"] = u("<Signature/>");
	expect(() => removeWordStore(zipSync(files))).toThrow();
});
test("PDF credentials remain by default and other signatures prevent export", async () => {
	const original = readFileSync("fixtures/signed.pdf");
	expect((await handle(original, true)).out).toBeUndefined();
	const pdf = await PDFDocument.load(original, { updateMetadata: false });
	pdf.catalog.set(
		PDFName.of("Perms"),
		pdf.context.obj({ DocMDP: { Type: "Sig" } }),
	);
	expect((await handle(await pdf.save(), true, true)).out).toBeUndefined();
});
