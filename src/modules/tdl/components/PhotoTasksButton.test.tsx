import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SectionConfig } from "../sections";
import type { RawPhotoTask } from "../photoTasks";
import { PhotoTasksButton } from "./PhotoTasksButton";

const createItem = vi.fn(async (_input: Record<string, unknown>) => ({ id: "item" }));
vi.mock("../repo", () => ({
  createItem: (input: Record<string, unknown>) => createItem(input),
}));

const readTodoPhoto = vi.fn();
vi.mock("../photoTasksApi", () => ({
  readTodoPhoto: (file: File, token: string, opts: unknown) => readTodoPhoto(file, token, opts),
}));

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

async function openWithPhoto(firstTitle = "Call Kyp about the glazing spec") {
  render(<PhotoTasksButton snapshot_date={DAY} />);
  fireEvent.click(screen.getByRole("button", { name: /tasks from photo/i }));
  const file = new File(["x"], "list.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByTestId("photo-tasks-camera"), { target: { files: [file] } });
  await screen.findByDisplayValue(firstTitle);
}

beforeEach(() => {
  createItem.mockClear();
  readTodoPhoto.mockReset();
  readTodoPhoto.mockResolvedValue({ tasks: TASKS, error: null });
  localStorage.clear();
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
});

describe("PhotoTasksButton", () => {
  it("sends the categories and the day with the photo", async () => {
    await openWithPhoto();
    expect(readTodoPhoto).toHaveBeenCalledWith(expect.any(File), "tok", {
      categories: [
        { key: "follow_ups", label: "Follow Ups" },
        { key: "tgm_tasks", label: "TGM Tasks" },
      ],
      today: DAY,
      note: "",
    });
  });

  it("reviews each draft on its own card and writes only on confirm", async () => {
    await openWithPhoto();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    expect(screen.getByText("“call kyp re glazing”")).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue("Call Kyp about the glazing spec"), {
      target: { value: "Call Kyp re glazing spec" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    expect(await screen.findByDisplayValue("Send the Smith invoice")).toBeInTheDocument();
    expect(screen.getByDisplayValue("20")).toBeInTheDocument();
    expect(screen.getByDisplayValue("2026-12-04")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    // The crossed-out item comes last and is flagged.
    expect(await screen.findByText(/crossed out/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^skip$/i }));

    expect(await screen.findByText("All 3 reviewed")).toBeInTheDocument();
    expect(createItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Add 2" }));
    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(2));
    expect(createItem.mock.calls[0][0]).toMatchObject({
      snapshot_date: DAY,
      section: "follow_ups",
      title: "Call Kyp re glazing spec",
      eisenhower_quadrant: "do_first",
    });
    expect(createItem.mock.calls[1][0]).toMatchObject({
      section: "tgm_tasks",
      title: "Send the Smith invoice",
      time_estimate_min: 20,
      due_date: "2026-12-04",
    });
    expect(await screen.findByText("2 tasks added, 1 skipped")).toBeInTheDocument();
  });

  it("holds a draft to the composer's rules before it can be added", async () => {
    // No category suggested → falls back to TGM Tasks, which needs minutes.
    readTodoPhoto.mockResolvedValue({ tasks: [TASKS[2]], error: null });
    await openWithPhoto("Buy tape");
    expect(screen.getByDisplayValue("TGM Tasks")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    expect(screen.getByText(/pick a quadrant/i)).toBeInTheDocument();
    expect(screen.getByText(/needs a minutes estimate/i)).toBeInTheDocument();
    expect(screen.getByText("1 of 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /do first/i }));
    fireEvent.change(screen.getByPlaceholderText("30"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    expect(await screen.findByText("All 1 reviewed")).toBeInTheDocument();
  });

  it("undo steps back onto the card as it was ruled", async () => {
    await openWithPhoto();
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
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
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
