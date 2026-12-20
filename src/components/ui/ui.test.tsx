import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Sheet } from "./Sheet";
import { DateChips, DayNav, dayLabel } from "./DayNav";
import { Segmented } from "./Segmented";
import { addDays, todayIsoDate } from "@/lib/utils";

describe("Sheet", () => {
  it("renders nothing when closed", () => {
    render(<Sheet open={false} onClose={() => {}} title="Tools">body</Sheet>);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("focuses the panel and closes on Escape, the scrim and the close button", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet open onClose={onClose} title="Tools">
        body
      </Sheet>,
    );
    const dialog = screen.getByRole("dialog", { name: "Tools" });
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(container.querySelector("[aria-hidden]")!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});

describe("DayNav", () => {
  it("labels nearby days by name", () => {
    const t = "2026-12-13";
    expect(dayLabel(t, t)).toBe("Today");
    expect(dayLabel("2026-12-12", t)).toBe("Yesterday");
    expect(dayLabel("2026-12-14", t)).toBe("Tomorrow");
  });
  it("steps days and blocks moving past max", () => {
    const today = todayIsoDate();
    const onChange = vi.fn();
    render(<DayNav value={today} onChange={onChange} max={today} />);
    fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
    expect(onChange).toHaveBeenCalledWith(addDays(today, -1));
    expect(screen.getByRole("button", { name: "Next day" })).toBeDisabled();
  });
});

describe("DateChips", () => {
  it("offers today and yesterday as one tap", () => {
    const today = todayIsoDate();
    const onChange = vi.fn();
    render(<DateChips value={today} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Yesterday" }));
    expect(onChange).toHaveBeenCalledWith(addDays(today, -1));
  });
});

describe("Segmented", () => {
  it("marks the selected tab", () => {
    const onChange = vi.fn();
    render(
      <MemoryRouter>
        <Segmented label="View" value="a" onChange={onChange} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "B" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
