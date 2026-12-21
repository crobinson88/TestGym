export const config = {
  models: {
    generate: "claude-sonnet-5-5",
    research: "claude-opus-5-5",
  },
  effort: {
    generate: "medium" as const,
    research: "high" as const,
  },
  namesPerBatch: 30,
  overGenerate: 60,
  maxNamesPerRun: 10,
  researchConcurrency: 3,
  // Vercel stops a function after its maxDuration (300s on the Hobby plan); stop first so the row says why.
  researchTimeLimitSec: 270,
  rdapConcurrency: 5,
  webSearchMaxUses: 15,
  webFetchMaxUses: 6,
  godaddyPerMinute: 55,
  godaddyTestDomain: "credithread.com",
  pricesPerMTok: {
    "claude-sonnet-5-5": { input: 2, output: 10 },
    "claude-opus-5-5": { input: 4, output: 20 },
  } as Record<string, { input: number; output: number }>,
  webSearchPerThousand: 10,
  businessContext:
    "CPS is a France-based (Chambéry, Savoie), ACPR-regulated B2B business for fashion brands: trade credit, collections, receivables financing and payment-data intelligence on which retailers pay. It works in the EU, UK, Switzerland and US. Byline: \"Trade assured, growth enabled.\" The name should carry: flow (money moving between brands and retailers), intelligence (we see who pays), the club (a network of brands that know each other), and security and funding.",
  suffixes: ["Nav", "Lytics", "Sight", "Map", "Logic", "Edge", "Score", "Labs", "Genius", "Ology", "Brain", "Lore", "Loom"],
};
