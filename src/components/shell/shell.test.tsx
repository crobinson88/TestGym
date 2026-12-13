import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BottomNav } from "./BottomNav";

const signOut = vi.fn();
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ signOut, offline: false, session: null, loading: false }) }));
vi.mock("./useModuleSummaries", () => ({ useModuleSummaries: () => ({ food: "1,100 kcal today", french: "12 due" }) }));

import MoreSheet from "./MoreSheet";

describe("BottomNav", () => {
  it("shows the three pinned tabs, the + and More", () => {
    const onLog = vi.fn();
    const onMore = vi.fn();
    render(
      <MemoryRouter>
        <BottomNav pinned={["today", "food", "stats"]} active="food" onLog={onLog} onMore={onMore} moreOpen={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Food" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Tasks" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Log something" }));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(onLog).toHaveBeenCalled();
    expect(onMore).toHaveBeenCalled();
  });
});

describe("MoreSheet", () => {
  beforeEach(() => signOut.mockReset());

  function renderSheet(onPin = vi.fn()) {
    render(
      <MemoryRouter>
        <MoreSheet open onClose={() => {}} pinned={["today", "tasks", "stats"]} onPin={onPin} />
      </MemoryRouter>,
    );
    return onPin;
  }

  it("lists every module that isn't a tab, with its live line", () => {
    renderSheet();
    expect(screen.getByRole("link", { name: /Food 1,100 kcal today/ })).toHaveAttribute("href", "/food");
    expect(screen.getByRole("link", { name: /French 12 due/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Today/ })).toBeNull();
  });

  it("swaps a tab: pick the slot, then the module", () => {
    const onPin = renderSheet();
    fireEvent.click(screen.getByRole("button", { name: "Tab 3: Stats. Change" }));
    fireEvent.click(screen.getByRole("button", { name: /Food/ }));
    expect(onPin).toHaveBeenCalledWith("food", 2);
  });

  it("needs a second tap to sign out", () => {
    renderSheet();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tap again to sign out" }));
    expect(signOut).toHaveBeenCalled();
  });
});
