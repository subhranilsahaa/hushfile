import { test, expect } from "vitest";
import { handle, raw } from "./engine";
import { strToU8 as u } from "fflate";
test("SVG", async () =>
	expect(
		raw(
			(
				await handle(
					u(
						'<svg xmlns="http://www.w3.org/2000/svg"><metadata>hidden</metadata><text>visible</text></svg>',
					),
					true,
				)
			).out ?? u("hidden"),
		),
	).not.toContain("hidden"));
