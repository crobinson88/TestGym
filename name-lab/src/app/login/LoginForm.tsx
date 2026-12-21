"use client";

import { LogIn } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorNote } from "@/components/ui";
import { safeNext } from "@/lib/passcode";

export function LoginForm() {
  const next = safeNext(useSearchParams().get("next"));
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!passcode.trim()) return setError("Enter the passcode.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Couldn't sign in.");
      window.location.assign(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign in.");
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="passcode" className="text-name">Passcode</label>
          <p id="passcode-hint" className="mt-1 text-detail text-muted">Ask the person who sent you this link.</p>
          <input
            id="passcode"
            type="password"
            autoComplete="current-password"
            autoFocus
            aria-describedby="passcode-hint"
            aria-invalid={!!error}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className={`mt-2 min-h-11 w-full rounded-xl border px-4 text-body focus:border-accent focus:outline-none ${error ? "border-error" : "border-line"}`}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" variant="primary" loading={busy} icon={<LogIn aria-hidden className="size-5" />} className="w-full">
          Continue
        </Button>
      </form>
    </Card>
  );
}
