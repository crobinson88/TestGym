import { describe, expect, it } from "vitest";
import { activeModuleKey, DEFAULT_PINNED, isFormRoute, MODULES, pinModule, resolvePinned } from "./modules";

describe("resolvePinned", () => {
  it("falls back to the defaults", () => {
    expect(resolvePinned(null)).toEqual([...DEFAULT_PINNED]);
    expect(resolvePinned("not json")).toEqual([...DEFAULT_PINNED]);
    expect(resolvePinned('{"a":1}')).toEqual([...DEFAULT_PINNED]);
  });
  it("keeps valid keys in order and drops unknowns and repeats", () => {
    expect(resolvePinned('["food","bogus","food","french"]')).toEqual(["food", "french", "today"]);
  });
  it("caps at three", () => {
    expect(resolvePinned('["food","french","time","hic"]')).toEqual(["food", "french", "time"]);
  });
});

describe("pinModule", () => {
  it("puts a module in a slot", () => {
    expect(pinModule(["today", "tasks", "stats"], "food", 2)).toEqual(["today", "tasks", "food"]);
  });
  it("swaps when the module is already pinned elsewhere", () => {
    expect(pinModule(["today", "tasks", "stats"], "stats", 0)).toEqual(["stats", "tasks", "today"]);
  });
});

describe("activeModuleKey", () => {
  it("matches the longest prefix", () => {
    expect(activeModuleKey("/")).toBe("today");
    expect(activeModuleKey("/add-cardio")).toBe("today");
    expect(activeModuleKey("/tdl/2026-12-13")).toBe("tasks");
    expect(activeModuleKey("/history/abc")).toBe("history");
    expect(activeModuleKey("/shares/stock/AAPL")).toBe("shares");
    expect(activeModuleKey("/workstreams")).toBeNull();
  });
  it("covers every module's own path", () => {
    for (const m of MODULES) expect(activeModuleKey(m.to)).toBe(m.key);
  });
});

describe("isFormRoute", () => {
  it.each([
    "/add",
    "/add-cardio",
    "/shares/add",
    "/shares/add-holding",
    "/shares/tips/add",
    "/shares/tips/add/abc",
    "/food/add/xyz",
    "/food/goals",
    "/expenses/add",
    "/reading/add",
    "/shares/stock/AAPL/model",
    "/shares/stock/AAPL/annotate",
    "/french/test/vocab",
    "/driving/test/all",
    "/hic/test/licensing",
    "/french/chat",
  ])("%s is a form", (p) => expect(isFormRoute(p)).toBe(true));
  it.each(["/", "/tdl/2026-12-13", "/food", "/shares", "/shares/stock/AAPL", "/history", "/french", "/address-book"])(
    "%s is not",
    (p) => expect(isFormRoute(p)).toBe(false),
  );
});
