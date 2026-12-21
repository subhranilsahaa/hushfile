import { test, expect } from "@playwright/test";
test("recommendations and local settings", async ({ page }) => {
	await page.goto("/");
	await page.screenshot({ path: "test-results/home.png" });
	const add = async () => {
		await page.locator("input[type=file]").setInputFiles(
			["My__Report.SVG", "My Report.SVG", "_Unchanged_.svg"].map((name) => ({
				name,
				mimeType: "image/svg+xml",
				buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
			})),
		);
		await expect(page.getByText("Clean 3 files", { exact: true })).toBeEnabled({
			timeout: 15000,
		});
		await expect(page.locator(".row").last()).toContainText("Ready", {
			timeout: 15000,
		});
	};
	await add();
	await expect(page.locator(".recs")).not.toContainText("_Unchanged_");
	await page.getByLabel("Separator").selectOption("-");
	await expect(page.locator(".recs")).toContainText("My-Report-clean.SVG");
	await page.getByLabel("Separator").selectOption("");
	await page.getByLabel("Base name 1").fill("../");
	await expect(page.getByText("Apply rename")).toBeDisabled();
	await page.getByLabel("Base name 1").fill("Better");
	await expect(page.locator(".recs")).toContainText("Better-clean.SVG");
	await page.getByText("Don't show again").click();
	await page.reload();
	await add();
	await expect(page.locator(".recs")).toHaveCount(0);
	await page.getByLabel("Settings").click();
	await page.getByLabel("Suggest download names").check();
	await page.getByText("← Back to files").click();
	await expect(page.locator(".recs")).toBeVisible();
	await page.getByText("Apply rename").click();
	await page.getByText("My Report.SVG", { exact: true }).click();
	await expect(page.locator("aside")).toContainText("My Report-clean (2).SVG");
});
