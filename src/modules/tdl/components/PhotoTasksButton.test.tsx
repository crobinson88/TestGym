import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { SectionConfig } from "../sections";
import type { RawPhotoTask } from "../photoTasks";
import type { LocalTdlItem } from "../types";
import { PhotoTasksButton } from "./PhotoTasksButton";

let nextId = 0;
const createItem = vi.fn(async (_input: Record<string, unknown>) => ({ id: `item-${++nextId}` }));
const setPriorityRank = vi.fn(async (_id: string, _rank: number | null) => null);
vi.mock("../repo", () => ({
  createItem: (input: Record<string, unknown>) => createItem(input),
  setPriorityRank: (id: string, rank: number | null) => setPriorityRank(id, rank),
}));

const readTodoPhoto = vi.fn();
vi.mock("../photoTasksApi", () => ({
  readTodoPhoto: (file: File, token: string, opts: unknown) => readTodoPhoto(file, token, opts),
}));

const fetchCalendarBusy = vi.fn();
const createCalendarEvents = vi.fn();
vi.mock("../calendarApi", () => ({
  fetchCalendarBusy: (...a: unknown[]) => fetchCalendarBusy(...a),
  createCalendarEvents: (...a: unknown[]) => createCalendarEvents(...a),
}));

let online = true;
vi.mock("@/lib/online", () => ({ useOnline: () => online }));

const CATEGORIES: SectionConfig[] = [
  { key: "follow_ups", label: "Follow Ups", hasDueDate: false, hasTimeEstimate: false, recurringSeeds: [] },
  { key: "tgm_tasks", label: "TGM Tasks", hasDueDate: true, hasTimeEstimate: true, recurringSeeds: [] },
];
vi.mock("../categories", () => ({ useCategories: () => CATEGORIES }));
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ session: { access_token: "tok" } }),
}));

const DAY = "2026-12-01";

const TASKS: RawPhotoTask[] = [
  {
    source: "call kyp re glazing",
    title: "Call Kyp about the glazing spec",
    notes: null,
    minutes: null,
    due_date: null,
    quadrant: "do_first",
    category: "follow_ups",
    crossed_out: false,
  },
  {
    source: "invoice smith",
    title: "Send the Smith invoice",
    notes: null,
    minutes: 20,
    due_date: "2026-12-04",
    quadrant: "schedule",
    category: "tgm_tasks",
    crossed_out: false,
  },
  {
    source: "buy tape",
    title: "Buy tape",
    notes: null,
    minutes: null,
    due_date: null,
    quadrant: null,
    category: null,
    crossed_out: true,
  },
];

async function openWithPhoto(items: LocalTdlItem[] = [], found = "Found 3 tasks") {
  render(<PhotoTasksButton snapshot_date={DAY} items={items} />);
  fireEvent.click(screen.getByRole("button", { name: /tasks from photo/i }));
  const file = new File(["x"], "list.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByTestId("photo-tasks-camera"), { target: { files: [file] } });
  await screen.findByText(found);
}

async function goThroughCards(firstTitle = "Call Kyp about the glazing spec") {
  fireEvent.click(screen.getByRole("button", { name: /go through them/i }));
  await screen.findByDisplayValue(firstTitle);
}

beforeEach(() => {
  nextId = 0;
  online = true;
  createItem.mockClear();
  setPriorityRank.mockClear();
  readTodoPhoto.mockReset();
  readTodoPhoto.mockResolvedValue({ tasks: TASKS, error: null });
  fetchCalendarBusy.mockReset();
  fetchCalendarBusy.mockResolvedValue([]);
  createCalendarEvents.mockReset();
  createCalendarEvents.mockResolvedValue({ created: 2, failed: 0, error: null });
  localStorage.clear();
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
});

describe("PhotoTasksButton", () => {
  it("sends the categories and the day with the photo, then lists what it read", async () => {
    await openWithPhoto();
    expect(readTodoPhoto).toHaveBeenCalledWith(expect.any(File), "tok", {
      categories: [
        { key: "follow_ups", label: "Follow Ups" },
        { key: "tgm_tasks", label: "TGM Tasks" },
      ],
      today: DAY,
      note: "",
    });
    expect(screen.getByText("Send the Smith invoice")).toBeInTheDocument();
    // A missing guess is called out on the overview.
    expect(screen.getAllByText("Time?")).toHaveLength(2);
    expect(screen.getByText("Crossed out")).toBeInTheDocument();
  });

  it("asks category, time and priority per card, plans the day, and writes only on confirm", async () => {
    await openWithPhoto();
    await goThroughCards();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    expect(screen.getByText("“call kyp re glazing”")).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue("Call Kyp about the glazing spec"), {
      target: { value: "Call Kyp re glazing spec" },
    });
    // No time on the page → it has to be answered.
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    expect(screen.getByText(/pick how long/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "45m" }));
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    // A written time that isn't a preset opens the minutes box.
    expect(await screen.findByDisplayValue("Send the Smith invoice")).toBeInTheDocument();
    expect(screen.getByDisplayValue("20")).toBeInTheDocument();
    expect(screen.getByDisplayValue("2026-12-04")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    expect(await screen.findByText(/crossed out — maybe done/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^skip$/i }));

    expect(await screen.findByText("All 3 reviewed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /plan the day/i }));

    await waitFor(() => expect(fetchCalendarBusy).toHaveBeenCalledWith("tok", DAY, 1));
    const book = await screen.findByRole("button", { name: "Add 2 tasks · book 2 blocks" });
    expect(createItem).not.toHaveBeenCalled();

    fireEvent.click(book);
    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(2));
    expect(createItem.mock.calls[0][0]).toMatchObject({
      snapshot_date: DAY,
      section: "follow_ups",
      title: "Call Kyp re glazing spec",
      eisenhower_quadrant: "do_first",
      time_estimate_min: 45,
    });
    expect(createItem.mock.calls[1][0]).toMatchObject({
      section: "tgm_tasks",
      title: "Send the Smith invoice",
      time_estimate_min: 20,
      due_date: "2026-12-04",
    });
    await waitFor(() => expect(createCalendarEvents).toHaveBeenCalledTimes(1));
    const [, events] = createCalendarEvents.mock.calls[0] as [string, { title: string; startDateTime: string }[]];
    // Do First goes before Schedule, from 9:00.
    expect(events.map((e) => e.title)).toEqual(["Call Kyp re glazing spec", "Send the Smith invoice"]);
    expect(events[0].startDateTime).toBe("2026-12-01T09:00:00");
    expect(events[1].startDateTime).toBe("2026-12-01T09:45:00");
    expect(await screen.findByText(/2 tasks added to/i)).toBeInTheDocument();
    expect(screen.getByText(/2 blocks booked/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to the board/i }));
    expect(screen.getByText("2 tasks added · 2 blocks booked")).toBeInTheDocument();
  });

  it("offers today's free priority slots and ranks the task on confirm", async () => {
    const holder = { id: "x", priority_rank: 1 } as LocalTdlItem;
    await openWithPhoto([holder]);
    await goThroughCards();
    expect(screen.getByRole("button", { name: "P1 (taken)" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "45m" }));
    fireEvent.click(screen.getByRole("button", { name: "P3" }));
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    // Claimed on an earlier card → taken on the next.
    await screen.findByDisplayValue("Send the Smith invoice");
    expect(screen.getByRole("button", { name: "P3 (taken)" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /^skip$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /plan now/i }));
    fireEvent.click(await screen.findByRole("button", { name: /just add the tasks/i }));

    await waitFor(() => expect(setPriorityRank).toHaveBeenCalledWith("item-1", 3));
    expect(createCalendarEvents).not.toHaveBeenCalled();
    expect(await screen.findByText(/not booked — block them any time/i)).toBeInTheDocument();
  });

  it("taking Claude's guesses adds the ready ones and asks only about the rest", async () => {
    await openWithPhoto();
    fireEvent.click(screen.getByRole("button", { name: /use claude's guesses/i }));
    // The Smith invoice had everything; the Kyp call has no time.
    expect(await screen.findByDisplayValue("Call Kyp about the glazing spec")).toBeInTheDocument();
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(screen.getByText("1 added · 0 skipped")).toBeInTheDocument();
  });

  it("goes straight to the plan when every live guess is complete", async () => {
    readTodoPhoto.mockResolvedValue({ tasks: [TASKS[1], TASKS[2]], error: null });
    await openWithPhoto([], "Found 2 tasks");
    fireEvent.click(screen.getByRole("button", { name: /use claude's guesses/i }));
    expect(await screen.findByRole("button", { name: "Add 1 task · book 1 block" })).toBeInTheDocument();
  });

  it("keeps the tasks and offers a retry when booking fails", async () => {
    readTodoPhoto.mockResolvedValue({ tasks: [TASKS[1]], error: null });
    createCalendarEvents.mockRejectedValueOnce(new Error("Calendar down"));
    await openWithPhoto([], "Found 1 task");
    fireEvent.click(screen.getByRole("button", { name: /use claude's guesses/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Add 1 task · book 1 block" }));
    expect(await screen.findByText(/booking the blocks failed: calendar down/i)).toBeInTheDocument();
    expect(createItem).toHaveBeenCalledTimes(1);

    createCalendarEvents.mockResolvedValueOnce({ created: 1, failed: 0, error: null });
    fireEvent.click(screen.getByRole("button", { name: /try booking again/i }));
    expect(await screen.findByText(/1 block booked/i)).toBeInTheDocument();
    expect(createItem).toHaveBeenCalledTimes(1);
  });

  it("offline, skips the calendar and just adds the tasks", async () => {
    online = false;
    readTodoPhoto.mockResolvedValue({ tasks: [TASKS[1]], error: null });
    await openWithPhoto([], "Found 1 task");
    fireEvent.click(screen.getByRole("button", { name: /use claude's guesses/i }));
    expect(await screen.findByText("You're offline")).toBeInTheDocument();
    expect(fetchCalendarBusy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add 1 task" }));
    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(1));
    expect(createCalendarEvents).not.toHaveBeenCalled();
  });

  it("holds a draft to the composer's rules before it can be added", async () => {
    // No category suggested → falls back to TGM Tasks.
    readTodoPhoto.mockResolvedValue({ tasks: [TASKS[2]], error: null });
    await openWithPhoto([], "Found 1 task");
    await goThroughCards("Buy tape");
    const category = screen.getByRole("group", { name: /which category/i });
    expect(within(category).getByRole("button", { name: /tgm tasks/i })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    expect(screen.getByText(/pick a quadrant/i)).toBeInTheDocument();
    expect(screen.getByText(/pick how long/i)).toBeInTheDocument();
    expect(screen.getByText("1 of 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /do first/i }));
    fireEvent.click(screen.getByRole("button", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    expect(await screen.findByText("All 1 reviewed")).toBeInTheDocument();
  });

  it("undo steps back onto the card as it was ruled", async () => {
    await openWithPhoto();
    await goThroughCards();
    fireEvent.change(screen.getByDisplayValue("Call Kyp about the glazing spec"), {
      target: { value: "Edited title" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^skip$/i }));
    await screen.findByDisplayValue("Send the Smith invoice");
    fireEvent.click(screen.getByRole("button", { name: /undo/i }));
    expect(await screen.findByDisplayValue("Edited title")).toBeInTheDocument();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("closing half-way writes nothing and says so", async () => {
    await openWithPhoto();
    await goThroughCards();
    fireEvent.click(screen.getByRole("button", { name: /^skip$/i }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(createItem).not.toHaveBeenCalled();
    expect(screen.getByText(/closed without saving — 1 decision discarded/i)).toBeInTheDocument();
  });

  it("explains an unreadable photo and offers another go", async () => {
    readTodoPhoto.mockResolvedValue({ tasks: [], error: "That doesn't look like a list." });
    render(<PhotoTasksButton snapshot_date={DAY} />);
    fireEvent.click(screen.getByRole("button", { name: /tasks from photo/i }));
    fireEvent.change(screen.getByTestId("photo-tasks-library"), {
      target: { files: [new File(["x"], "cat.jpg", { type: "image/jpeg" })] },
    });
    expect(await screen.findByText("That doesn't look like a list.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try another photo/i }));
    expect(screen.getByRole("button", { name: /take photo/i })).toBeInTheDocument();
  });
});
