import { test, expect } from "vitest";
import { handle } from "./engine";
import { zipSync, unzipSync, strToU8 as u, strFromU8 as s } from "fflate";
test("Word properties only", async () => {
	const text = "SynthGen user42 prompt https://example.org";
	const file = zipSync({
		"[Content_Types].xml": u("<Types/>"),
		"word/document.xml": u("<body>" + text + "</body>"),
		"docProps/core.xml": u(
			"<properties><creator>" +
				text +
				"</creator><watermark>stay</watermark></properties>",
		),
	});
	const out = unzipSync(
		(await handle(file, true, false, false)).out ?? new Uint8Array(),
	);
	expect(s(out["docProps/core.xml"])).toBe(
		"<properties><watermark>stay</watermark></properties>",
	);
	expect(s(out["word/document.xml"])).toContain(text);
});
test("reject unknown", async () =>
	expect((await handle(u("video"), true)).out).toBeUndefined());
