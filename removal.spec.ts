import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Reader, Context } from "@contentauth/c2pa-node";
import { createAsset } from "@trustnxt/c2pa-ts/asset";
import sharp from "sharp";
import { unzipSync } from "fflate";
for (const ext of ["docx", "pdf", "svg", "png", "jpeg", "webp"])
	test("confirmed removal " + ext, async ({ page }) => {
		const path =
			ext === "svg" ? "public/hushfile-logo.svg" : "fixtures/signed." + ext;
		const original = readFileSync(path);
		const mimeType =
			ext === "docx"
				? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
				: ext === "pdf"
					? "application/pdf"
					: ext === "svg"
						? "image/svg+xml"
						: "image/" + ext;
		await page.goto("/");
		await page.locator("input[type=file]").setInputFiles([path, path]);
		await expect(page.locator(".row").last()).toContainText("Unchanged", {
			timeout: 15000,
		});
		const remove = page.getByLabel("Remove embedded C2PA manifest");
		if (!(await remove.isVisible()))
			await page.getByText("Content Credentials options").click();
		if (!(await remove.count()))
			console.log(
				ext,
				(await page.locator("aside").textContent())?.slice(-550),
			);
		await expect(remove).toBeVisible({ timeout: 1500 });
		page.once("dialog", (d) => d.dismiss());
		await remove.check({ timeout: 1000 }).catch(() => {});
		await expect(page.getByLabel("Keep existing credentials")).toBeChecked();
		page.once("dialog", (d) => d.accept());
		await remove.check();
		await expect(page.locator(".row").last()).toContainText("Unchanged");
		await page.getByText("Clean file", { exact: true }).click();
		await expect(page.locator("aside")).toContainText("Export verification", {
			timeout: 10000,
		});
		const pending = page.waitForEvent("download");
		await page.getByRole("button", { name: "Download", exact: true }).click();
		const copy = await pending;
		expect(copy.suggestedFilename()).toBe(
			ext === "svg" ? "hushfile-logo-clean.svg" : "signed-clean." + ext,
		);
		const buffer = readFileSync(await copy.path());
		const context = new Context({
			verify: {
				remoteManifestFetch: false,
				ocspFetch: false,
				verifyTrust: false,
			},
		});
		expect(
			await Reader.fromAsset({ buffer: original, mimeType }, context),
		).toBeTruthy();
		expect(await Reader.fromAsset({ buffer, mimeType }, context)).toBeNull();
		if (ext === "png" || ext === "jpeg") {
			expect(
				await (await createAsset(original)).getManifestJUMBF(),
			).toBeTruthy();
			expect(await (await createAsset(buffer)).getManifestJUMBF()).toBeFalsy();
		}
		if (ext === "docx") {
			const parts = unzipSync(buffer);
			expect(parts["META-INF/content_credential.c2pa"]).toBeUndefined();
			expect(parts["word/document.xml"]).toEqual(
				unzipSync(original)["word/document.xml"],
			);
			expect(Buffer.from(parts["docProps/core.xml"]).toString()).not.toContain(
				"PrivateWriter",
			);
		} else if (ext === "pdf") {
			expect(buffer.toString("latin1")).not.toMatch(
				/C2PA_Manifest|jumdc2pa|\/Author/,
			);
		} else
			expect(
				(await sharp(original).raw().toBuffer()).equals(
					await sharp(buffer).raw().toBuffer(),
				),
			).toBe(true);
		expect(original.equals(readFileSync(path))).toBe(true);
	});
test("other signatures and changed asset remain unchanged", async ({
	page,
}) => {
	const logo = readFileSync("public/hushfile-logo.svg", "utf8");
	await page.goto("/");
	for (const value of [
		logo.replace("#F2C14E", "#F2C14F"),
		logo.replace(
			"</svg>",
			"<Signature xmlns='http://www.w3.org/2000/09/xmldsig#'/></svg>",
		),
	]) {
		await page.locator("input[type=file]").setInputFiles({
			name: "modified.svg",
			mimeType: "image/svg+xml",
			buffer: Buffer.from(value),
		});
		await expect(page.locator(".row").last()).toContainText("Failed", {
			timeout: 10000,
		});
		await expect(page.getByLabel("Remove embedded C2PA manifest")).toHaveCount(
			0,
		);
		await expect(page.getByText("Clean file", { exact: true })).toHaveCount(0);
	}
});
