import { test, expect } from "@playwright/test";
import { Packer, Document, Paragraph } from "docx";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
test("local mixed batch and unchanged names", async ({ page }) => {
	const leaks: string[] = [];
	page.on("request", (r) => {
		if (
			r.method() !== "GET" ||
			(!r.url().startsWith("http://127.0.0.1:4197/") &&
				!r.url().startsWith("blob:"))
		)
			leaks.push(r.url());
	});
	await page.goto("/");
	const doc = await Packer.toBuffer(
		new Document({
			creator: "HiddenWriter",
			sections: [{ children: [new Paragraph("Visible")] }],
		}),
	);
	const pdf = await PDFDocument.create();
	pdf.addPage();
	pdf.setAuthor("HiddenWriter");
	const files = [
		{
			name: "Keep_Me.docx",
			mimeType:
				"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			buffer: doc,
		},
		{
			name: "Doc.pdf",
			mimeType: "application/pdf",
			buffer: Buffer.from(await pdf.save()),
		},
	];
	for (const type of ["png", "jpeg", "webp"] as const)
		files.push({
			name: "sample." + type,
			mimeType: "image/" + type,
			buffer: await sharp({
				create: { width: 25, height: 25, channels: 3, background: "#127385" },
			})
				[type]()
				.toBuffer(),
		});
	await page.locator("input[type=file]").setInputFiles([
		...files,
		{
			name: "unreadable".repeat(19) + ".pdf",
			mimeType: "application/pdf",
			buffer: Buffer.from("invalid"),
		},
		{
			name: "signed.svg",
			mimeType: "image/svg+xml",
			buffer: readFileSync("public/hushfile-logo.svg"),
		},
	]);
	await expect(page.locator(".row").last()).toContainText("Unchanged", {
		timeout: 25000,
	});
	await page.getByText("Clean 5 files", { exact: true }).click();
	await expect(page.getByText("Download all (ZIP)")).toBeEnabled({
		timeout: 25000,
	});
	const download = page.waitForEvent("download");
	await page.getByText("Download all (ZIP)").click();
	const out = unzipSync(readFileSync(await (await download).path()));
	expect(Object.keys(out)).toEqual([
		"Keep_Me-clean.docx",
		"Doc-clean.pdf",
		"sample-clean.png",
		"sample-clean.jpeg",
		"sample-clean.webp",
	]);
	expect(leaks).toEqual([]);
});
