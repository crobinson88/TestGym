import { describe, expect, it } from "vitest";
import type { SectionConfig } from "./sections";
import {
  describePhotoReview,
  isIsoDate,
  normaliseDrafts,
  photoTaskNotes,
  summarisePhotoReview,
  validatePhotoDraft,
  type PhotoTaskDraft,
} from "./photoTasks";

const CATS: SectionConfig[] = [
  { key: "follow_ups", label: "Follow Ups", hasDueDate: false, hasTimeEstimate: false, recurringSeeds: [] },
  { key: "tgm_tasks", label: "TGM Tasks", hasDueDate: true, hasTimeEstimate: true, recurringSeeds: [] },
];

function draft(over: Partial<PhotoTaskDraft> = {}): PhotoTaskDraft {
  return {
    key: "p0",
    source: "call kyp re glazing",
    title: "Call Kyp about the glazing spec",
    notes: "",
    estimate: "",
    dueDate: "",
    quadrant: "schedule",
    section: "follow_ups",
    crossedOut: false,
    ...over,
  };
}

describe("isIsoDate", () => {
  it("accepts real dates only", () => {
    expect(isIsoDate("2026-12-04")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("Fri")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });
});

describe("normaliseDrafts", () => {
  it("keeps valid fields and drops the rest", () => {
    const [d] = normaliseDrafts(
      [
        {
          source: "quote ocean rd 30m fri!!",
          title: "Send the Ocean Rd quote",
          notes: "incl. glazing",
          minutes: 30.4,
          due_date: "2026-12-04",
          quadrant: "do_first",
          category: "tgm_tasks",
          crossed_out: false,
        },
      ],
      CATS,
      "follow_ups",
    );
    expect(d).toMatchObject({
      key: "p0",
      title: "Send the Ocean Rd quote",
      notes: "incl. glazing",
      estimate: "30",
      dueDate: "2026-12-04",
      quadrant: "do_first",
      section: "tgm_tasks",
      crossedOut: false,
    });
  });

  it("falls back for unknown categories, bad quadrants, minutes and dates", () => {
    const [d] = normaliseDrafts(
      [{ title: "x", category: "nope", quadrant: "urgent", minutes: -5, due_date: "next week" }],
      CATS,
      "follow_ups",
    );
    expect(d).toMatchObject({ section: "follow_ups", quadrant: null, estimate: "", dueDate: "" });
  });

  it("uses the page wording when there is no title and drops blank items", () => {
    const drafts = normaliseDrafts(
      [{ source: "  ", title: "" }, { source: "buy milk", title: "  " }],
      CATS,
      "follow_ups",
    );
    expect(drafts.map((d) => d.title)).toEqual(["buy milk"]);
  });

  it("moves crossed-out items to the back, keeping page order otherwise", () => {
    const drafts = normaliseDrafts(
      [
        { title: "a", crossed_out: true },
        { title: "b" },
        { title: "c", crossed_out: true },
        { title: "d" },
      ],
      CATS,
      "follow_ups",
    );
    expect(drafts.map((d) => d.title)).toEqual(["b", "d", "a", "c"]);
  });
});

describe("photoTaskNotes", () => {
  it("adds the page wording when the title reworded it", () => {
    expect(photoTaskNotes(draft({ notes: "ask for spec" }))).toBe(
      "ask for spec\nFrom photo: “call kyp re glazing”",
    );
  });
  it("leaves it out when the title is the page wording", () => {
    expect(photoTaskNotes(draft({ source: "Buy milk", title: "buy milk" }))).toBeNull();
  });
});

describe("validatePhotoDraft", () => {
  it("builds the create input, dropping fields the category doesn't show", () => {
    const v = validatePhotoDraft(draft({ estimate: "30", dueDate: "2026-12-04" }), CATS, "2026-12-01");
    expect(v).toEqual({
      ok: true,
      input: {
        snapshot_date: "2026-12-01",
        section: "follow_ups",
        is_recurring: false,
        title: "Call Kyp about the glazing spec",
        notes: "From photo: “call kyp re glazing”",
        eisenhower_quadrant: "schedule",
        time_estimate_min: null,
        due_date: null,
      },
    });
  });

  it("keeps minutes and due date where the category has them", () => {
    const v = validatePhotoDraft(
      draft({ section: "tgm_tasks", estimate: "45", dueDate: "2026-12-04" }),
      CATS,
      "2026-12-01",
    );
    expect(v.ok && v.input).toMatchObject({ time_estimate_min: 45, due_date: "2026-12-04" });
  });

  it("holds a photo task to the composer's rules", () => {
    const v = validatePhotoDraft(
      draft({ section: "tgm_tasks", title: " ", quadrant: null, estimate: "" }),
      CATS,
      "2026-12-01",
    );
    expect(v).toEqual({
      ok: false,
      errors: { title: true, estimate: true, quadrant: true, section: false },
    });
  });

  it("rejects a category that no longer exists", () => {
    const v = validatePhotoDraft(draft({ section: "gone" }), CATS, "2026-12-01");
    expect(v.ok).toBe(false);
  });
});

describe("summary", () => {
  it("counts and describes the pass", () => {
    const rulings = [
      { draft: draft(), action: "add" as const },
      { draft: draft(), action: "add" as const },
      { draft: draft(), action: "skip" as const },
    ];
    expect(summarisePhotoReview(rulings)).toEqual({ added: 2, skipped: 1 });
    expect(describePhotoReview(rulings)).toBe("2 tasks added, 1 skipped");
    expect(describePhotoReview([])).toBe("Nothing reviewed");
  });
});
