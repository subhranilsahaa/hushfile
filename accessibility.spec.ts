import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const width of [375, 1440])
	test("accessible flow " + width, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.emulateMedia({ colorScheme: width === 375 ? "dark" : "light" });
		await page.goto("/");
		const audit = async () => {
			await page.evaluate(async () => {
				await document.fonts.ready;
				await Promise.allSettled(
					document.getAnimations().map((a) => a.finished),
				);
			});
			const report = await new AxeBuilder({ page })
				.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
				.analyze();
			expect
				.soft(
					report.violations.map((v) => [
						v.id,
						v.nodes.map((n) => [n.target, n.failureSummary]),
					]),
				)
				.toEqual([]);
		};
		await audit();
		const settings = page.getByLabel("Settings", { exact: true });
		await settings.focus();
		await page.keyboard.press("Enter");
		await expect(page.getByRole("dialog")).toBeVisible();
		await page
			.getByLabel("Appearance")
			.selectOption(width === 375 ? "light" : "dark");
		await expect(page.locator("html")).toHaveAttribute(
			"data-theme",
			width === 375 ? "light" : "dark",
		);
		await audit();
		await page.keyboard.press("Escape");
		await expect(settings).toBeFocused();
		await page
			.locator("input[type=file]")
			.setInputFiles("fixtures/signed.docx");
		await expect(page.locator(".row")).toContainText("Review credentials", {
			timeout: 15000,
		});
		await audit();
		const row = page.locator(".select-file");
		await row.focus();
		await page.keyboard.press("Enter");
		await expect(
			page.getByLabel("Remove embedded C2PA manifest"),
		).toBeVisible();
		await audit();
		if (width === 375) {
			await page.keyboard.press("Escape");
			await expect(row).toBeFocused();
		}
	});
