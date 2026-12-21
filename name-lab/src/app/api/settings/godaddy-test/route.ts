import { config } from "../../../../../config";
import { money } from "@/lib/domains";
import { GoDaddyError, godaddyCheck, godaddyCredential } from "@/lib/godaddy";
import { ok } from "@/lib/http";
import { setGoDaddyStatus } from "@/lib/settings";

export const runtime = "nodejs";

export async function POST() {
  const cred = godaddyCredential();
  if (!cred) return ok({ ok: false, message: "No GoDaddy key set. Add GODADDY_PAT (or key + secret) to the environment variables." });
  const domain = config.godaddyTestDomain;
  try {
    const gd = (await godaddyCheck([domain], cred)).get(domain);
    if (!gd) throw new GoDaddyError("parse", "GoDaddy returned no result");
    await setGoDaddyStatus({ state: "ok", message: "Working" });
    const price = gd.price !== null ? ` at ${money(gd.price, gd.currency)}/yr` : "";
    return ok({ ok: true, message: `Connected. ${domain} is ${gd.available ? `available${price}` : "not available"}.` });
  } catch (e) {
    const err = e as GoDaddyError;
    await setGoDaddyStatus({ state: err.kind === "denied" ? "denied" : "error", message: err.message });
    return ok({ ok: false, message: err.message });
  }
}
