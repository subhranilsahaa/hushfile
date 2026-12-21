import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFileSync } from "node:fs";
test("hidden watermark removal defaults on and is selectable per PDF", async ({
	page,
}) => {
	const d = await PDFDocument.create();
	d.addPage();
	d.setSubject("Hidden watermark tag");
	await page.goto("/");
	await page
		.locator("input[type=file]")
		.setInputFiles({
			name: "sample.pdf",
			mimeType: "application/pdf",
			buffer: Buffer.from(await d.save()),
		});
	const box = page.getByLabel("Remove detected hidden watermarks");
	await expect(box).toBeChecked({ timeout: 10000 });
	await box.uncheck();
	await box.check();
	await page.getByText("Clean files", { exact: true }).click();
	const pending = page.waitForEvent("download");
	await page.getByText("Download sample-clean.pdf").click();
	const output = await PDFDocument.load(
		readFileSync(await (await pending).path()),
		{ updateMetadata: false },
	);
	expect(output.getSubject()).toBeUndefined();
});
