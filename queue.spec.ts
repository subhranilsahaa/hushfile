import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Reader, Context } from "@contentauth/c2pa-node";
import { PDFDocument } from "pdf-lib";
const long =
	"A very long original filename with many words and numbers 12345 " +
	"abcdefghij".repeat(6) +
	".pdf";
for (const width of [360, 1280]) {
	test.describe("queue " + width, () => {
		test.use({
			viewport: { width, height: 740 },
			hasTouch: width < 700,
			isMobile: width < 700,
		});
		test("reviews credentials, cleans and downloads from a long name", async ({
			page,
		}) => {
			const mobile = width < 700;
			const buffer = readFileSync("fixtures/signed.pdf");
			const mimeType = "application/pdf";
			await page.goto("/");
			await page
				.locator("input[type=file]")
				.setInputFiles({ name: long, mimeType, buffer });
			const review = page.getByRole("button", {
				name: "Review credentials",
				exact: true,
			});
			await expect(review).toBeEnabled({ timeout: 15000 });
			if (mobile) await review.tap();
			else await review.click();
			const aside = page.locator("aside");
			await expect(aside).toBeVisible();
			await expect(aside).not.toContainText("-clean.pdf");
			await expect(aside).not.toContainText("claim_generator_info");
			const radio = page.getByLabel("Remove embedded C2PA manifest");
			await expect(radio).toBeEnabled();
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(width);
			await page.screenshot({ path: "test-results/review-" + width + ".png" });
			page.once("dialog", (d) => d.accept());
			if (mobile) await radio.tap();
			else await radio.check();
			await page
				.getByRole("button", { name: "Clean file", exact: true })
				.click();
			await expect(page.locator(".row")).toContainText("Copy available", {
				timeout: 15000,
			});
			if (mobile) await page.locator(".file-state").tap();
			await expect(aside).toContainText("Export verification");
			const pending = page.waitForEvent("download");
			await aside.locator(".download-file").click();
			const output = readFileSync(await (await pending).path());
			expect((await PDFDocument.load(output)).getPageCount()).toBe(
				(await PDFDocument.load(buffer)).getPageCount(),
			);
			expect(
				await Reader.fromAsset(
					{ buffer: output, mimeType },
					new Context({
						verify: { ocspFetch: false, remoteManifestFetch: false },
					}),
				),
			).toBeNull();
			if (mobile)
				await page.getByRole("button", { name: "Close", exact: true }).tap();
			await expect(
				page.getByRole("button", { name: "Download", exact: true }),
			).toBeEnabled();
		});
		test("twenty rows, cancellation, selection and clearing", async ({
			page,
		}) => {
			await page.goto("/");
			const input = page.locator("input[type=file]");
			const item = {
				name: long,
				mimeType: "application/pdf",
				buffer: readFileSync("fixtures/signed.pdf"),
			};
			await input.setInputFiles(
				Array.from({ length: 20 }, (_, i) => ({
					...item,
					name: i + " " + long,
				})),
			);
			const rows = page.locator(".row");
			await expect(rows).toHaveCount(20);
			await rows.last().locator(".select-file").click();
			await expect(page.locator("aside .report-title h3")).toHaveText(
				"19 " + long,
			);
			if (width < 700) await page.getByLabel("Close", { exact: true }).tap();
			await rows.first().locator(".remove-file").click();
			await expect(rows).toHaveCount(19);
			await expect(page.locator(".active")).toContainText("19 " + long);
			await page.getByText("Clear all").click();
			await expect(rows).toHaveCount(0);
			await input.setInputFiles(item);
			await expect(rows).toHaveCount(1);
			await expect(rows).toContainText("Review credentials", {
				timeout: 15000,
			});
			await page.screenshot({ path: "test-results/queue-" + width + ".png" });
			await rows.locator(".remove-file").click();
			await expect(
				page.getByRole("button", { name: "Choose files" }),
			).toBeVisible();
		});
	});
}
