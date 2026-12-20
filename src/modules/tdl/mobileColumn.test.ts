import { describe, expect, it } from "vitest";
import { resolveMobileColumn } from "./mobileColumn";

describe("resolveMobileColumn", () => {
  it("keeps a remembered column that is on the board", () => {
    expect(resolveMobileColumn("product", ["__priorities__", "product"])).toBe("product");
  });
  it("falls back to the first column when the remembered one is gone", () => {
    expect(resolveMobileColumn("deleted", ["__priorities__", "product"])).toBe("__priorities__");
  });
  it("falls back to the first column with nothing remembered", () => {
    expect(resolveMobileColumn(null, ["product"])).toBe("product");
  });
  it("is null with no columns", () => {
    expect(resolveMobileColumn("product", [])).toBeNull();
  });
});
