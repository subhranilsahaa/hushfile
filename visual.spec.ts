import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { env } from "node:process";
test.skip(!env.CAPTURE_UI, "Run with CAPTURE_UI=1 for the visual review");
for (const width of [375, 768, 1440])
	for (const colorScheme of ["light", "dark"] as const) {
		test("visual " + width + " " + colorScheme, async ({ page }) => {
			const phone = width === 375;
			await page.setViewportSize({
				width,
				height: phone ? 844 : width === 768 ? 1024 : 960,
			});
			await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
			const sample = await PDFDocument.create();
			sample.setAuthor("Avery Jordan");
			sample.setProducer("Office Writer");
			sample.addPage().drawText("Overview");
			const input = page.locator("input[type=file]");
			const item = {
				name: "Project overview and research notes for the autumn workshop.pdf",
				mimeType: "application/pdf",
				buffer: Buffer.from(await sample.save()),
			};
			const shot = async (state: string) => {
				await page.evaluate(() => document.fonts.ready);
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth),
				).toBeLessThanOrEqual(width);
				await page.screenshot({
					path:
						"qa-captures/" + width + "-" + colorScheme + "-" + state + ".png",
					animations: "disabled",
				});
			};
			await page.goto("/");
			await shot("empty");
			await page.locator("body").dispatchEvent("dragover");
			await expect(page.getByText("Release to add")).toBeVisible();
			await shot("dragging");
			await page.locator("body").dispatchEvent("dragleave");
			let resume = () => {};
			const paused = new Promise<void>((r) => {
				resume = r;
			});
			await page.route("**/*.wasm", async (route) => {
				await paused;
				await route.continue();
			});
			await input.setInputFiles(item);
			await expect(page.locator(".row")).toContainText("Scanning");
			await shot("scanning");
			resume();
			await expect(page.locator(".row")).toContainText("Ready", {
				timeout: 15000,
			});
			const select = page.locator(".row").first().locator(".select-file");
			const close = page.getByRole("button", { name: "Close", exact: true });
			if (phone) await select.click();
			await page.getByText("Show values", { exact: true }).click();
			await shot("findings");
			if (phone) await close.click();
			await page
				.getByRole("button", { name: "Clean file", exact: true })
				.click();
			await expect(page.locator(".row")).toContainText("Partial", {
				timeout: 15000,
			});
			if (phone) await select.click();
			await shot("cleaned");
			if (phone) await close.click();
			await input.setInputFiles({
				...item,
				name: "Incomplete.pdf",
				buffer: Buffer.from("bad"),
			});
			await expect(page.locator(".row").last()).toContainText(
				/Failed|Unsupported/,
			);
			if (phone) await page.locator(".select-file").last().click();
			await shot("error");
			if (phone) await close.click();
			await input.setInputFiles(
				Array.from({ length: 18 }, (_, i) => ({
					name: "Workshop notes " + (i + 1) + ".svg",
					mimeType: "image/svg+xml",
					buffer: Buffer.from(
						'<svg xmlns="http://www.w3.org/2000/svg"><metadata>Example</metadata></svg>',
					),
				})),
			);
			await expect(page.locator(".row")).toHaveCount(20);
			await select.click();
			if (phone) await close.click();
			await page.evaluate(() => window.scrollTo(0, 0));
			await shot("batch");
		});
	}
