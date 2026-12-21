import { defineConfig } from "@playwright/test";
export default defineConfig({
	timeout: 60000,
	testMatch: "*.spec.ts",
	use: { channel: "msedge", baseURL: "http://127.0.0.1:4197" },
	webServer: { command: "npm run preview", url: "http://127.0.0.1:4197" },
});
