import { test, expect } from "vitest";
import { suggest, names } from "./names";
test("names", () => {
	expect(suggest("_aB___2_.DOCX")).toBe("_aB 2_");
	expect(names(["x.doc", "x.doc"], [])[1]).toBe("x-clean (2).doc");
});
