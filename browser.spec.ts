import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
for (const width of [360, 1280])
	test("local " + width, async ({ page }) => {
		await page.setViewportSize({ width, height: 810 });
		const bad: string[] = [];
		page.on("request", (r) => {
			if (
				r.method() !== "GET" ||
				(!r.url().startsWith("http://127.0.0.1:4197") &&
					!r.url().startsWith("blob:"))
			)
				bad.push(r.url());
		});
		page.on("pageerror", (e) => console.log(e.message));
		await page.goto("/");
		await page.locator("input[type=file]").setInputFiles({
			name: "My__File.SVG",
			mimeType: "image/svg+xml",
			buffer: Buffer.from(
				'<svg xmlns="http://www.w3.org/2000/svg"><metadata>hidden</metadata><text>visible</text></svg>',
			),
		});
		await expect(page.locator(".row")).toContainText("Ready", {
			timeout: 10000,
		});
		await expect(page.locator(".recs")).toContainText(
			"My__File-clean.SVG → My File-clean.SVG",
		);
		await page.getByText("Apply rename").click();
		await page.getByText("Clean file", { exact: true }).click();
		await expect(page.locator(".row")).toContainText("Partial");
		const pending = page.waitForEvent("download");
		await page.getByRole("button", { name: "Download", exact: true }).click();
		const copy = await pending;
		expect(copy.suggestedFilename()).toBe("My File-clean.SVG");
		expect(readFileSync(await copy.path(), "utf8")).toContain("<svg");
		expect(
			await page.evaluate(() => document.body.scrollWidth),
		).toBeLessThanOrEqual(width);
		await page
			.locator("input[type=file]")
			.setInputFiles("public/hushfile-logo.svg");
		if (width < 768)
			await page.locator(".row").last().locator(".select-file").click();
		await expect(page.locator("aside")).toContainText("Signer trust", {
			timeout: 10000,
		});
		expect(bad).toEqual([]);
	});
