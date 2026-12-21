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

## Where things live

| What | Where |
| --- | --- |
| Naming rules, banned words, conflict and ruled-out lists | `rules.json` (also editable in Settings) |
| Models, limits, prices, default business context | `config.ts` (models, max names per run and business context can be overridden in Settings) |
| Prompts sent to Claude | `prompts/generate.md`, `prompts/research.md` |
| Saved runs, results and the Possible list | `data/namelab.db` (SQLite; back it up by copying the file) |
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

Research jobs run in the Next.js server process (3 at a time) and stream progress to the browser over server-sent events. If the server restarts mid-run, those names are marked "Interrupted" and can be re-run.
