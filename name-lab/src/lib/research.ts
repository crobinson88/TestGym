import type Anthropic from "@anthropic-ai/sdk";
import { config } from "../../config";
import { addUsage, anthropic, emptyUsage, FALLBACK_BETA, loadPrompt } from "./anthropic";
import { money } from "./domains";
import { parseModelOutput, type ModelOutput } from "./researchResult";
import type { DomainCheck, Usage } from "./types";

export type AiStage = "companies" | "linkedin" | "trademark";

const TM = /trademark|uspto|euipo|tmview|inpi|wipo|ipo\.gov\.uk|justia|trademarkia|markinton|nice class|tsdr/;
const LISTING = /afternic|sedo|hugedomains|dan\.com|for sale|domain price|godaddy/;

export function stageForQuery(input: unknown): AiStage | null {
  const q = JSON.stringify(input ?? "").toLowerCase();
  if (q.includes("linkedin")) return "linkedin";
  if (TM.test(q)) return "trademark";
  if (LISTING.test(q)) return null;
  return "companies";
}

export function domainFacts(d: DomainCheck): string {
  const lines = [`- RDAP status: ${d.status === "free" ? "not registered" : d.status === "error" ? "check failed" : "registered"}`];
  if (d.registrar) lines.push(`- Registrar: ${d.registrar}`);
  if (d.created) lines.push(`- Created: ${d.created.slice(0, 10)}`);
  if (d.nameservers.length) lines.push(`- Nameservers: ${d.nameservers.join(", ")}`);
  if (d.status === "sale") lines.push("- Nameservers point to a domain marketplace, so it is probably for sale.");
  if (d.godaddy) {
    lines.push(
      `- GoDaddy: ${d.godaddy.available ? "available to register" : "not available"}${
        d.godaddy.price !== null ? ` at ${money(d.godaddy.price, d.godaddy.currency)}/yr` : ""
      }`,
    );
  }
  if (d.note) lines.push(`- Note: ${d.note}`);
  return lines.join("\n");
}

const RETRY = (error: string) =>
  `Your reply couldn't be read: ${error}. Reply again with only the corrected JSON object in the shape asked for, no other text.`;

export async function researchWithClaude(opts: {
  name: string;
  domain: DomainCheck;
  businessContext: string;
  model: string;
  onStage: (stage: AiStage) => void;
  signal?: AbortSignal;
}): Promise<{ output: ModelOutput; usage: Usage }> {
  const { name, domain, model } = opts;
  const prompt = loadPrompt("research.md", {
    name,
    name_lower: name.toLowerCase(),
    business_context: opts.businessContext,
    domain_facts: domainFacts(domain),
  });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
  let usage = emptyUsage();
  let container: string | undefined;
  let retried = false;

  for (let turn = 0; turn < 10; turn++) {
    const stream = anthropic().beta.messages.stream({
      model,
      max_tokens: 32000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: config.effort.research },
      tools: [
        { type: "web_search_20260318", name: "web_search", max_uses: config.webSearchMaxUses },
        { type: "web_fetch_20260318", name: "web_fetch", max_uses: config.webFetchMaxUses },
      ],
      messages,
      ...(container ? { container } : {}),
    }, { signal: opts.signal });
    stream.on("contentBlock", (block) => {
      if (block.type === "server_tool_use") {
        const stage = stageForQuery(block.input);
        if (stage) opts.onStage(stage);
      }
    });
    const msg = await stream.finalMessage();
    usage = addUsage(usage, model, msg.usage);
    if (msg.container?.id) container = msg.container.id;

    if (msg.stop_reason === "refusal") throw new Error("Claude declined to research this name.");
    if (msg.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: msg.content });
      continue;
    }
    if (msg.stop_reason === "max_tokens") throw new Error("Research reply was cut off (max tokens). Re-run it.");

    const text = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const parsed = parseModelOutput(text);
    if (parsed.ok) return { output: parsed.value, usage };
    if (retried) throw new Error(`Research reply wasn't valid JSON after a retry: ${parsed.error}`);
    retried = true;
    messages.push({ role: "assistant", content: msg.content }, { role: "user", content: RETRY(parsed.error) });
  }
  throw new Error("Research didn't finish after several resumes. Re-run it.");
}

export async function mockResearch(name: string, domain: DomainCheck, onStage: (s: AiStage) => void): Promise<ModelOutput> {
  const h = [...name.toLowerCase()].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5);
  const wait = () => new Promise((r) => setTimeout(r, 700 + (h % 700)));
  const slug = name.toLowerCase();
  onStage("companies");
  await wait();
  onStage("linkedin");
  await wait();
  onStage("trademark");
  await wait();
  const rival = (["none", "loose", "close"] as const)[h % 3];
  const risk = (["Low", "Low–Med", "Medium", "Med–High", "High"] as const)[h % 5];
  const near = `${name.slice(0, -1)}${name.endsWith("a") ? "o" : "a"}`;
  return {
    com_listing:
      domain.status === "sale"
        ? h % 2
          ? { asking_price: 2500 + (h % 8) * 500, price_label: null, url: `https://www.afternic.com/domain/${slug}.com` }
          : { asking_price: null, price_label: "Price on request", url: `https://sedo.com/search/details/?domain=${slug}.com` }
        : null,
    similar:
      rival === "none"
        ? []
        : [
            {
              name: near,
              country: "UK",
              sector: rival === "close" ? "B2B trade credit" : "interior design",
              size: "11–50 staff",
              url: `https://example.com/mock/${near.toLowerCase()}`,
              note: "Mock finding: one letter away",
            },
          ],
    rival,
    linkedin_found:
      rival === "none" ? [] : [{ name: near, url: `https://www.linkedin.com/company/${near.toLowerCase()}` }],
    trademark: {
      risk,
      reason:
        risk === "Low"
          ? "No identical or close marks found in classes 9, 35, 36 or 42 (mock)."
          : `${near.toUpperCase()} EUTM 018${h % 1000000}, cl. 36, registered (mock).`,
      marks:
        risk === "Low"
          ? []
          : [
              {
                mark: near.toUpperCase(),
                owner: `${near} Ltd`,
                number: `018${h % 1000000}`,
                classes: [36, 42],
                status: "registered",
                office: "EUIPO",
                url: `https://www.tmdn.org/tmview/#/tmview/results?basicSearch=${near}`,
              },
            ],
    },
    summary:
      risk === "High" || rival === "close"
        ? `${name} clashes with an existing name in our sector; probably not worth pursuing (mock data).`
        : `${name} looks clear enough to keep on the list (mock data).`,
    unverified: h % 4 === 0 ? [`Possible INPI mark ${name.toUpperCase()}: register not checked (mock)`] : [],
  };
}
