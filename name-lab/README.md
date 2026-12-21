# Name Lab

Name a company in two steps:

1. **Generate**: give it themes and words, get 30 names that already pass the naming rules, each with a meaning and a quick .com check. Tick the ones you like.
2. **Research**: for the ticked names (up to 10 at a time), Claude checks the .com, similar companies, LinkedIn and trademarks, with a source link for every finding. Save the good ones to the **Possible list** and export it.

Desk checks, not legal clearance. Ask counsel to run full EU, French, UK and US searches on finalists.

## Set up (once)

1. **Install Node.js.** Download the LTS version from https://nodejs.org and run the installer.
2. **Open a terminal in this folder.** On a Mac: open Terminal, type `cd ` (with a space), drag the `name-lab` folder onto the window and press Enter.
3. **Add your keys.** Copy `.env.example` to a new file called `.env.local` in the same folder, and fill it in:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   GODADDY_PAT=gd_pat_...
   ```
   - Anthropic key: https://console.anthropic.com → API keys. Or, if you have the `ant` command line tool, run `ant auth login` instead and leave this line blank. If Claude Code ever warns that its own `/login` is expiring, run `/login` in Claude Code first.
   - GoDaddy: a personal access token goes in `GODADDY_PAT`. An older developer key goes in `GODADDY_API_KEY` and `GODADDY_API_SECRET` instead. GoDaddy is optional: without it, .com checks use RDAP only, with no prices.
   - `.env.local` never leaves your computer and is never committed.
   - To use the shared online database from your computer, also add `NAMELAB_DATABASE_URL` (see **Put it online**). Without it, local runs keep their data in memory.
4. **Install the app:**
   ```
   npm install
   ```

## Run

```
npm run dev
```

Open http://localhost:3000.

To try the app without spending API credits, run `npm run dev:mock`. It uses made-up names and research results (marked "mock"). Add `MOCK_DOMAINS=1` in front to fake the .com checks too: `MOCK_DOMAINS=1 npm run dev:mock`.

Then in the app:

- Go to **Settings** and press **Test GoDaddy connection**. If it says the account can't use availability checks, GoDaddy limits that API to some accounts; the app falls back to RDAP.
- Each research run shows its token use and an estimated cost under every name. The cost depends mostly on how many searches Claude runs (web searches are $10 per 1,000, on top of tokens).

## Put it online (Vercel + Supabase)

The online version is one shared Name Lab: everyone with the link sees the same research and Possible list.

1. **Database.** Name Lab keeps its data in its own `namelab` section (schema) of the TestGym Supabase project. It signs in as `namelab_app`, a database login that can use that section and nothing else: none of the gym, food, expense or email tables. The tables and the login are already set up (`supabase/schema.sql`, then `supabase/role.sql`). What's left is one password and one connection string:
   1. **Set the login's password.** In Supabase, open the TestGym project → **SQL Editor** → **New query**, and run this with a password you make up (letters, numbers and hyphens only, at least 24 characters):
      ```sql
      alter role namelab_app with password 'your-long-password-here';
      ```
      Then delete that query from the editor's list, so the password isn't kept there.
   2. **Build the connection string.** Click **Connect** at the top of the project, choose **Transaction pooler**, and copy the URI. It looks like `postgresql://postgres.rgslyxzeyjiypzilpxpf:[YOUR-PASSWORD]@aws-…pooler.supabase.com:6543/postgres`. Change the start from `postgres.` to `namelab_app.` and put your password in place of `[YOUR-PASSWORD]`. That whole line is `NAMELAB_DATABASE_URL`.
2. **Website (Vercel).** In Vercel: **Add New → Project**, import this GitHub repository, and set **Root Directory** to `name-lab`. Under **Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `ANTHROPIC_API_KEY` | Your Anthropic key |
   | `GODADDY_PAT` | Your GoDaddy token (optional) |
   | `NAMELAB_DATABASE_URL` | The connection string from step 1 |

   Then press **Deploy**. Vercel gives you a link like `name-lab-xxxx.vercel.app`: send it to whoever should use it.
3. **Optional passcode.** Anyone with the link can use the app, including running research on your Anthropic account. To require a passcode instead, add `APP_PASSCODE` in Vercel and redeploy; people then enter it once per device. Remove it to open the app up again.
4. **If the database password ever leaks:** run the `alter role` line again with a new password, update `NAMELAB_DATABASE_URL` in Vercel and redeploy. The worst a leaked one could do is read or change Name Lab's own research.

Good to know:

- Search engines are told not to list the site, so only people you send the link to should find it.
- It's worth setting a monthly spend limit for your Anthropic key in the Claude Console, as a cap on what the link can cost.
- Each name gets about 4½ minutes of research (Vercel's Hobby plan stops a server task at 5 minutes). If one runs out of time, it says so; press **Re-run**. On Vercel Pro you can raise `researchTimeLimitSec` in `config.ts` and `maxDuration` in `src/app/api/research/route.ts`.
- Research runs while someone has the **Research** page open. If everyone closes it, unfinished names wait and carry on the next time anyone opens it.
- Vercel's free Hobby plan is meant for personal, non-commercial use; for a team at work, Vercel asks you to use Pro.

## Where things live

| What | Where |
| --- | --- |
| Naming rules, banned words, conflict and ruled-out lists | Edited in Settings and stored in the database; `rules.json` is the starting set |
| Models, limits, prices, default business context | `config.ts` (models, max names per run and business context can be overridden in Settings) |
| Prompts sent to Claude | `prompts/generate.md`, `prompts/research.md` |
| Saved runs, results and the Possible list | The `namelab` schema in the TestGym Supabase project (`supabase/schema.sql`, login in `supabase/role.sql`). Run locally without `NAMELAB_DATABASE_URL` and they're kept in memory until you stop the app |
| Register quick links (TMview, USPTO, INPI, WIPO, UK IPO) | `src/lib/view.ts` → `registerLinks` |

## How the checks work

- **.com, step 1**: Verisign RDAP for every name (404 = not registered; marketplace nameservers such as Afternic or Sedo = for sale). For free names, GoDaddy confirms availability and gives the yearly price; if GoDaddy says a "free" name can't be registered, GoDaddy wins.
- **Research**: RDAP and GoDaddy again, then Claude (`claude-opus-5-5`, with web search and web fetch) researches marketplace asking prices, similar companies, LinkedIn pages (search only; LinkedIn blocks automated checks, so set Free/Taken by hand after **Check on LinkedIn**) and trademarks in classes 9, 25, 35, 36 and 42. Findings without a URL are moved to "Not verified".
- **Generation**: `claude-sonnet-5-5` proposes 60 names. The rules in `rules.json` are applied in code, and it tops up until 30 pass. Names already researched are skipped unless you tick "Allow names already researched".

## For developers

```
npm test           # vitest: rules, Levenshtein, RDAP and GoDaddy parsers, research JSON, exports
npm run typecheck
npm run build
```

Storage goes through `src/lib/store.ts`: Postgres (the `namelab` schema, via the `postgres` driver set up for Supabase's transaction pooler) when `NAMELAB_DATABASE_URL` is set, otherwise an in-memory store. `npm test` runs the store tests against Postgres too when `NAMELAB_TEST_DATABASE_URL` points at a throwaway database with `supabase/schema.sql` applied. Research rows are queued in the database; each poll of `GET /api/research` (the Research page polls every 2.5s while anything is unfinished) claims queued rows up to 3 running at once (`namelab.claim_research`) and runs them with `after()` once the response is sent. A row still "running" well past the time limit is marked as an error, since the server that ran it has gone. `src/middleware.ts` is an optional passcode gate, on only when `APP_PASSCODE` is set (the cookie holds a hash of it).
