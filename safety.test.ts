import { test, expect } from "vitest";
import { zipSync, strToU8 as u, unzipSync, strFromU8 } from "fflate";
import { handle } from "./engine";
import { PDFDocument } from "pdf-lib";
for (const key of [
	"../path",
	"_xmlsignatures/sig.xml",
	"word/media/v.mp4",
	"word/embeddings/item.bin",
	"word/unsafe.xml",
])
	test("skip " + key, async () => {
		const b = zipSync({
			"[Content_Types].xml": u("<Types/>"),
			"word/document.xml": u("<body/>"),
			[key]: u(key.includes("unsafe") ? "<!DOCTYPE test><test/>" : "<test/>"),
		});
		expect((await handle(b, true)).out).toBeUndefined();
	});
test("retain field properties", async () => {
	const b = zipSync({
		"[Content_Types].xml": u("<Types/>"),
		"word/document.xml": u("<body><instrText>AUTHOR</instrText></body>"),
		"docProps/core.xml": u(
			"<properties><creator>linked</creator></properties>",
		),
	});
	expect(
		strFromU8(
			unzipSync((await handle(b, true)).out ?? u(""))["docProps/core.xml"],
		),
	).toContain("linked");
});
test("discard previous PDF revision", async () => {
	const d = await PDFDocument.create();
	d.addPage();
	const old = Buffer.from(await d.save({ useObjectStreams: false })).toString(
		"latin1",
	);
	const prev = old.match(/startxref\s+(\d+)/)?.[1];
	const next = old + "\n";
	const obj = "99 0 obj\n<< /Producer (unique-history) >>\nendobj\n";
	const b = Buffer.from(
		next +
			obj +
			"xref\n99 1\n" +
			String(next.length).padStart(10, "0") +
			" 00000 n \ntrailer\n<< /Size 100 /Root 2 0 R /Info 99 0 R /Prev " +
			prev +
			" >>\nstartxref\n" +
			(next.length + obj.length) +
			"\n%%EOF",
		"latin1",
	);
	const result = await handle(b, true);
	expect(result.out).toBeDefined();
	expect(Buffer.from(result.out ?? []).toString("latin1")).not.toContain(
		"unique-history",
	);
	expect(result.notes.some((x) => x[0].includes("revisions"))).toBe(true);
});
