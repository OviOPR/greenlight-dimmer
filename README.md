# GreenLight Dimmer · AI Energy Monitor

*Turn AI down, not off.*

A dashboard that watches the AI agents (ServiceNow KB AI, LEAP, Duplicate Incidents, Claude, GPT, Copilot), estimates their energy and CO₂e, flags anomalies and ranks the savings.

> **All data in `data/` is simulated** (90 days, 7 agents, fixed seed). Energy is estimated, not measured.

## Run it

```bash
npm start            # or: python3 -m http.server 8080
```

Open http://localhost:8080. No build step; open it through a server, not as a file, because the page fetches `data/*.json`.

## Structure

| Path | What it is |
|---|---|
| `index.html` | Page layout (hero, KPIs, ServiceNow footprint, charts, tables, regions, ESRS E1 view, methodology) |
| `src/dashboard.js` | Calculations (`dash.calc`) and charts (`dash.draw`), built with d3 v7 |
| `src/dash-runtime.js` | Small local stand-in for the Claude dashboard `dash` API: loads JSON, runs calcs, redraws on resize |
| `src/dashboard.css` | Dashboard styles (Apple-style cards) |
| `src/theme.css` | Colour tokens; dark by default, light when the OS is in light mode |
| `data/daily.json` | Calls, tokens, kWh, CO₂e per agent per day |
| `data/totals.json` | 90-day totals per agent |
| `data/recs.json` | Recommended actions with kWh saved (applied one after another, no double counting) |
| `data/scale.json` | ServiceNow volumes: 53,000 KB articles, 9,000 duplicates, 2M+ incidents |
| `data/regions.json` | Grid intensity per hosting region (g CO₂e/kWh) |
| `data/oceanv2.json` | **Real** usage of the oceanv2 agents (calls, tokens, cost per day and agent), from `scripts/import-oceanv2.py` |
| `vendor/d3.min.js` | d3 v7, vendored so the page works offline |
| `scripts/simulate-servicenow.py` | ServiceNow usage simulator: writes a usage CSV for scenarios (see `docs/usage-csv.md`) |
| `scripts/import-usage.py` | Imports usage CSVs (simulator, ServiceNow export, other platforms) into `data/`; preview by default, `--apply` to write |
| `data/import/` | Sample simulator output (baseline, matches today's data within about 1%) |
| `scripts/build-artifact.py` | `npm run build:artifact`: single-file page in `dist/` for publishing as a Claude artifact |
| `docs/` | Demo script, deck figures, and the comparison of energy coefficients with published figures |

## Energy model

- kWh = tokens × Wh per 1k tokens (by model class: large, medium, small) × PUE 1.2
- CO₂e = kWh × grid intensity (EU-West 250, EU-North 40, US-East 380 g/kWh)
- Coefficients are illustrative. In production, replace them with AI Energy Score / EcoLogits values and token counts from the providers' usage APIs.

## Live pilot: oceanv2 agents

The oceanv2 (Nereus) agents log every model call with tokens and cost in Supabase (`agent_runs`, `agent_steps`). To refresh:

```bash
cd "/Users/opreaovidiu/ocean 2" && corepack pnpm db:start   # local oceanv2 database
cd /Users/opreaovidiu/Claude/greenlight-dimmer && python3 scripts/import-oceanv2.py
```

The Nereus chat assistant is imported as `nereus-chat` from `public.chat_usage` (oceanv2 migration `20261203000012_usage_logging.sql`), together with cached input tokens. Calls, tokens and cost are measured; energy is estimated from output tokens (large class, 1.5 Wh per 1k × PUE 1.2) and CO₂e assumes US-East. These figures are shown in their own section and are not added to the simulated totals.

## ServiceNow simulator and CSV import

All platforms share one CSV format (one row per day and agent: calls, tokens, cost, model class, region), described in `docs/usage-csv.md`.

```bash
python3 scripts/simulate-servicenow.py --duplicates 0 --no-retry-loop --out data/import/sn-scenario.csv
python3 scripts/import-usage.py data/import/sn-scenario.csv           # preview: old vs new per agent
python3 scripts/import-usage.py data/import/sn-scenario.csv --apply   # write data/*.json
```

The agents in the CSV replace their rows; the others are kept. Without `--apply` nothing changes. After an apply, update the key figures in `CLAUDE.md` and the deck, or revert with `git checkout data/`. A real ServiceNow export in the same columns is imported the same way.

## ESRS E1 view

- AI services run in the providers' data centres, so their emissions are reported as Scope 3, category 1 (purchased services), location-based.
- The region of each agent is inferred from its CO₂e/kWh ratio, matched against `data/regions.json`.
- Annualized values scale the 90 days by 365/90. E1-4 reductions are the planning scenario, not an adopted target.
- "Download CSV" exports the table with a simulated-data note.

## Planning scenario (from the deck's ROI slide)

€130k to build once, €12k a month to run, €10k per new agent; break-even in month 12; +€548k net after 3 years with 12 more agents. Assumes 5× the simulated volume. A scenario, not a quote.

## Next steps

1. Replace `data/*.json` with real usage logs and billing exports (keep the same columns).
2. Swap the coefficients for AI Energy Score / EcoLogits values once real token counts are in. Reviewed in `docs/energy-coefficients.md`: the current average (0.32 Wh per request) sits between Google's and OpenAI's published figures, so the data was left as is.
3. Add a connector to ServiceNow (KB AI, LEAP, Duplicate Incidents first). The CSV format, simulator and import are ready; what is left is a script that pulls the AI usage logs through the REST Table API and writes that CSV (table name to confirm with the ServiceNow admin).
4. ~~Add region / ESRS E1 reporting views.~~ Done: "Energy and emissions by region" and "ESRS E1 reporting view" (E1-3 to E1-6, CSV export). Renewable share and market-based emissions stay empty until the providers share that data.
