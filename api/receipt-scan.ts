// Photo → structured data endpoint. A few AI jobs share one function to stay
// within Vercel's Serverless-Function budget (like french-chat doubling as the
// sentence generator):
//   kind:"receipt" (default) — a receipt's line items (+ tax/tip/total) for the
//                              bill-splitter.
//   kind:"food"             — a meal's estimated calories + protein from a photo,
//                              for the Food Diary's photo logging.
//   kind:"food-text"        — the same estimate from a typed food description
//                              (no image), for logging food by name.
//   kind:"todo-photo"       — a photographed to-do list (handwritten page,
//                              whiteboard, sticky notes) drafted into tasks for
//                              the to-do list's one-at-a-time review.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
// authedUser/serviceClient/json are generic infra helpers that happen to live
// in the fireflies module; reuse rather than duplicate the auth gate.
import { authedUser, json, serviceClient } from "./_fireflies.js";

// One vision call. A long handwritten list read by Sonnet can run well past a
// receipt, so give it the full minute.
export const maxDuration = 60;

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

const Receipt = z.object({
  merchant: z.string().nullable(),
  items: z.array(
    z.object({
      name: z.string(),
      // The line-item price (quantity already multiplied in), in the receipt's
      // currency. Modifiers/sub-lines should fold into the parent item.
      amount: z.number(),
    }),
  ),
  tax: z.number().nullable(),
  tip: z.number().nullable(),
  total: z.number().nullable(),
});

const FoodEstimate = z.object({
  // A short human label for the food or meal, e.g. "Grilled chicken salad".
  name: z.string(),
  // Whole-meal estimates for the full portion shown.
  calories: z.number(),
  protein: z.number(),
  // 0..1 rough confidence; low when the photo is ambiguous or not food.
  confidence: z.number(),
  // Non-empty only when the image is not food or is unreadable.
  error: z.string().nullable(),
});

const QUADRANT_KEYS = ["do_first", "schedule", "delegate", "eliminate"] as const;

const PhotoTasks = z.object({
  tasks: z.array(
    z.object({
      // Exactly what is written on the page for this item, so the reviewer can
      // check the reading against the drafted title.
      source: z.string(),
      // A clean, actionable task title drafted from the source.
      title: z.string(),
      // Sub-points, context or detail written under/next to the item.
      notes: z.string().nullable(),
      // Whole minutes: the written duration, else a realistic estimate — every
      // task is headed for a time block, so it needs a length.
      minutes: z.number().nullable(),
      // YYYY-MM-DD, only when the page gives a date or weekday.
      due_date: z.string().nullable(),
      quadrant: z.enum(QUADRANT_KEYS).nullable(),
      // One of the supplied category keys, or null when none fits.
      category: z.string().nullable(),
      // Ticked, struck through or otherwise marked done on the page.
      crossed_out: z.boolean(),
    }),
  ),
  // Non-empty only when the image holds no readable list.
  error: z.string().nullable(),
});

type Body = {
  imageBase64?: string;
  mediaType?: string;
  kind?: string;
  note?: string;
  // Food description for the text-only estimate (kind:"food-text").
  text?: string;
  // kind:"todo-photo": the to-do categories to sort into, and the day the
  // tasks land on (resolves "Fri" / "tomorrow" on the page).
  categories?: { key?: unknown; label?: unknown }[];
  today?: string;
};

const RECEIPT_SYSTEM =
  "You read a photo of a restaurant or store receipt and extract its line items. " +
  "One entry per purchased item, with its price as a number (no currency symbol). " +
  "If a quantity is shown, give the line's total price, not the unit price. " +
  "Fold modifiers and sub-lines into their parent item. " +
  "Do NOT include subtotal, tax, tip/gratuity, or total as items — return tax and " +
  "tip in their own fields, and the grand total in `total`. Use null when a field " +
  "is absent. If the image is not a readable receipt, return an empty items array.";

const FOOD_SYSTEM =
  "You are a nutrition estimator. From a photo of food, estimate the total " +
  "calories (kcal) and grams of protein for the ENTIRE portion shown, not per " +
  "100g. Judge portion size from plates, utensils, hands, and packaging for scale. " +
  "Give a concise name for the food or meal. Round calories to the nearest 5 and " +
  "protein to the nearest gram. Set confidence in [0,1] — lower it when the food, " +
  "portion, or hidden ingredients (oils, dressings) are ambiguous. If the image is " +
  'not food or is unreadable, set error to a short message, name to "", and calories ' +
  "and protein to 0. Never refuse; give your best single estimate.";

const FOOD_TEXT_SYSTEM =
  "You are a nutrition estimator. From a short text description of a food or " +
  "meal, estimate the total calories (kcal) and grams of protein for the portion " +
  "described. If the description gives a quantity or serving size, use it; " +
  "otherwise assume one typical single serving. Give a concise name for the food " +
  "or meal. Round calories to the nearest 5 and protein to the nearest gram. Set " +
  "confidence in [0,1] — lower it when the portion or ingredients are vague. If " +
  'the text does not describe a food, set error to a short message, name to "", ' +
  "and calories and protein to 0. Never refuse; give your best single estimate.";

const TODO_PHOTO_SYSTEM =
  "You read a photo of a to-do list — a handwritten notebook page, a whiteboard, " +
  "sticky notes, a printed or on-screen list — and draft each item into a task. " +
  "One entry per distinct item, in the order it appears. Put the exact wording " +
  "from the page (best reading of the handwriting, abbreviations kept) in " +
  "`source`, and a short, clear, actionable title in `title` — expand obvious " +
  "abbreviations, start with a verb where natural, but do not invent detail. " +
  "Indented sub-points belong in the parent's `notes`, not as separate tasks, " +
  "unless they are clearly separate jobs. Set `minutes` to the written duration " +
  "(\"30m\", \"1h\" → 60) when there is one; otherwise give your best realistic " +
  "estimate of how long the task takes, rounded to 15, 30, 45, 60, 90, 120 or 180 " +
  "— the user will plan these into time blocks and confirm each length. Set `due_date` (YYYY-MM-DD) only when a date or " +
  "weekday is written, resolving weekdays and words like \"tomorrow\" against the " +
  "given today's date (a bare weekday means its next occurrence on or after " +
  "today). Suggest an Eisenhower `quadrant` from urgency/importance cues on the " +
  "page (stars, underlines, \"urgent\", \"!!\", deadlines → do_first; plain items " +
  "→ schedule); null only when there is nothing to go on. Pick `category` from " +
  "the given category keys when one clearly fits, else null. Set `crossed_out` " +
  "when the item is ticked, struck through or marked done. Ignore headings, " +
  "dates written as page titles, doodles and margin noise. If the image holds no " +
  "readable list, return no tasks and set `error` to a short message.";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request: Request): Promise<Response> {
  try {
    const supabase = serviceClient();
    if (!(await authedUser(request, supabase))) return json({ error: "unauthorized" }, 401);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "init failed" }, 500);
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return json({ error: "invalid body" }, 400);
  }

  const { imageBase64, mediaType, kind } = body;
  const isFood = kind === "food";
  const isFoodText = kind === "food-text";
  const isTodoPhoto = kind === "todo-photo";

  // The text-only food estimate takes a description instead of an image.
  const description =
    typeof body.text === "string" && body.text.trim() ? body.text.trim().slice(0, 500) : null;
  if (isFoodText && !description) return json({ error: "missing text" }, 400);

  if (!isFoodText) {
    if (!imageBase64) return json({ error: "missing imageBase64" }, 400);
    if (!mediaType || !MEDIA_TYPES.includes(mediaType as MediaType)) {
      return json({ error: "unsupported mediaType" }, 400);
    }
  }

  try {
    const anthropic = new Anthropic();

    if (isFoodText) {
      const result = await anthropic.messages.parse({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        system: FOOD_TEXT_SYSTEM,
        output_config: { format: zodOutputFormat(FoodEstimate) },
        messages: [
          { role: "user", content: `Estimate the nutrition of this food: ${description}` },
        ],
      });
      const parsed = result.parsed_output;
      if (!parsed) return json({ error: "could not estimate" }, 422);
      return json(
        {
          name: parsed.name,
          calories: Math.max(0, Math.round(parsed.calories)),
          protein: Math.max(0, Math.round(parsed.protein)),
          confidence: parsed.confidence,
          error: parsed.error,
        },
        200,
      );
    }

    if (isTodoPhoto) {
      const categories = (Array.isArray(body.categories) ? body.categories : [])
        .filter(
          (c): c is { key: string; label: string } =>
            typeof c?.key === "string" && typeof c?.label === "string",
        )
        .slice(0, 40)
        .map((c) => ({ key: c.key.slice(0, 80), label: c.label.slice(0, 80) }));
      const today =
        typeof body.today === "string" && ISO_DATE.test(body.today)
          ? body.today
          : new Date().toISOString().slice(0, 10);
      const hint =
        typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 300) : null;
      const context = [
        `Today is ${today}.`,
        categories.length
          ? `Category keys (key: label): ${categories.map((c) => `${c.key}: ${c.label}`).join("; ")}.`
          : "No categories — leave category null.",
        hint ? `Context from the user: ${hint}` : null,
        "Draft the tasks on this list.",
      ]
        .filter(Boolean)
        .join("\n");
      const result = await anthropic.messages.parse({
        model: "claude-sonnet-4-6",
        max_tokens: 4000,
        system: TODO_PHOTO_SYSTEM,
        output_config: { format: zodOutputFormat(PhotoTasks) },
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: mediaType as MediaType, data: imageBase64 },
              },
              { type: "text", text: context },
            ],
          },
        ],
      });
      const parsed = result.parsed_output;
      if (!parsed) return json({ error: "could not read the list" }, 422);
      return json(parsed, 200);
    }

    if (isFood) {
      const hint =
        typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 300) : null;
      const result = await anthropic.messages.parse({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        system: FOOD_SYSTEM,
        output_config: { format: zodOutputFormat(FoodEstimate) },
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: mediaType as MediaType, data: imageBase64 },
              },
              {
                type: "text",
                text: hint
                  ? `Estimate the nutrition of this food. Context from the user: ${hint}`
                  : "Estimate the nutrition of this food.",
              },
            ],
          },
        ],
      });
      const parsed = result.parsed_output;
      if (!parsed) return json({ error: "could not read photo" }, 422);
      return json(
        {
          name: parsed.name,
          calories: Math.max(0, Math.round(parsed.calories)),
          protein: Math.max(0, Math.round(parsed.protein)),
          confidence: parsed.confidence,
          error: parsed.error,
        },
        200,
      );
    }

    const result = await anthropic.messages.parse({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 2000,
      system: RECEIPT_SYSTEM,
      output_config: { format: zodOutputFormat(Receipt) },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mediaType as MediaType, data: imageBase64 },
            },
            { type: "text", text: "Extract the line items from this receipt." },
          ],
        },
      ],
    });

    const parsed = result.parsed_output;
    if (!parsed) return json({ error: "could not read receipt" }, 422);
    return json(parsed, 200);
  } catch (e) {
    console.error("receipt-scan failed", e);
    return json({ error: e instanceof Error ? e.message : "scan failed" }, 500);
  }
}
