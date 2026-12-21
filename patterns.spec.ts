import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { unzipSync } from "fflate";
test("content changes are per-file and off by default", async ({ page }) => {
	const buffer = await sharp({
		create: { width: 4, height: 4, channels: 3, background: "#071323" },
	})
		.png()
		.toBuffer();
	await page.goto("/");
	await page
		.locator("input[type=file]")
		.setInputFiles(
			["first.png", "second.png"].map((name) => ({
				name,
				mimeType: "image/png",
				buffer,
			})),
		);
	const box = page.getByLabel("Reduce hidden patterns in content");
	await expect(box).toBeEnabled({ timeout: 15000 });
	await expect(box).not.toBeChecked();
	await box.check();
	await page.getByRole("button", { name: "second.png", exact: true }).click();
	await expect(box).not.toBeChecked();
	await page.getByText("Clean files", { exact: true }).click();
	const pending = page.waitForEvent("download");
	await page.getByText("Download ZIP").click();
	const files = unzipSync(readFileSync(await (await pending).path()));
	for (const [name, expected] of [
		["first", [6, 18, 34]],
		["second", [7, 19, 35]],
	] as const) {
		const raw = await sharp(files[name + "-clean.png"])
			.raw()
			.toBuffer();
		expect([...raw.subarray(0, 3)]).toEqual(expected);
	}
});
