# GreenLight Dimmer

### Turn AI down, not off.

**Know what your AI agents cost in energy and carbon, and how to cut it without switching anything off.**

GreenLight Dimmer turns token usage into kilowatt-hours and CO₂e, finds the waste (retry loops, oversized models, full re-processing), ranks what to change, and prepares ESRS E1 datapoints for CSRD. In the simulated demo scenario the plan cuts energy by 72%.

| 🧩 **AI skill** | 📊 **Dashboard** | 🔌 **Real ServiceNow data** |
|---|---|---|
| For Claude Code, GitHub Copilot and OpenCode. Ask in plain words, get kWh, CO₂e and a plan. | Six pages for demos and reviews, light and dark, with a slide mode. | Reads Now Assist usage from a live instance, read-only and aggregates only. |

Built by Capgemini Engineering for the AI Hackathon 2026 · ESG, with the emphasis on **E**.

**▶ [Open the live dashboard](https://claude.ai/artifact/JvnEBieeALQBLqayv6Ezc3)** · skill `v1.0.5` · ServiceNow read-only · light and dark

![GreenLight Dimmer: the Overview page](docs/img/overview.png)

⭐ **Find it in the [Capgemini AI artifacts catalog](https://artifacts.engine.capgemini.com/)**: search **greenlight-dimmer** (Community). If it helps you, a star helps others find it.

## Install the skill

```bash
apm install https://assets.engine.capgemini.com/engine_ooprea/greenlight_dimmer
```

Run it from your project's root. Add `--target claude` (or `copilot`, `opencode`) if no assistant is detected; pin a release with `#v1.0.5`. Needs [APM](https://microsoft.github.io/apm/) and Python 3; nothing else to install.

## Ask your assistant

- *"Here is our AI usage export. How much energy and CO₂e did our agents use last quarter, and which agent is the biggest?"*
- *"Why did ServiceNow Duplicate Incidents spike in late October? What should we change first?"*
- *"Prepare the ESRS E1 datapoints for our AI services, location- and market-based."*
- *"Show me what this skill does"*, which runs it on a simulated demo fleet.

## What you get

On the demo fleet (`assets/demo-fleet.csv`, simulated, 7 agents, 90 days):

> **1,465 kWh · 385 kg CO₂e** (location-based) · 4.6 M calls · baseline energy model, estimates from tokens
>
> | Agent | kWh | Share | Wh / call | Retries |
> |---|---:|---:|---:|---:|
> | ServiceNow KB AI | 738.7 | 50% | 0.72 | 3.0% |
> | ServiceNow LEAP | 364.0 | 25% | 0.20 | 2.0% |
> | Copilot – M365 Summaries | 112.7 | 8% | 0.69 | 3.0% |
>
> **5 anomaly days** · ServiceNow Duplicate Incidents, Oct 24–28, up to 2.8× its normal: a retry loop.
>
> **ESRS E1** · E1-5 energy 1.47 MWh, 100% renewable (provider reports) · E1-6 Scope 3 cat. 1: 0.38 t CO₂e location-based, 0.02 t market-based.

Then it ranks the reductions (smaller models for simple requests, process only changed items, retire duplicate content, cap retries…) and shows the EcoLogits figure as an upper bound. The skill uses three standard model classes, so its total differs slightly from the dashboard below (1,465 vs 1,493 kWh).

---

## The dashboard

> **About the data.** The fleet of 7 agents (marked **Demo**) is simulated over 90 days; its dates move forward by whole weeks when the page opens, so the period ends in the current week. The oceanv2 agents and ServiceNow live (marked **Live**) are real usage. Energy and emissions are always estimated from tokens, never measured. See [Methodology](#methodology).

---

## At a glance

| | |
|---|---|
| **1,493 kWh** | used by the 7 demo agents in 90 days (simulated) |
| **81%** | of it from three ServiceNow agents |
| **−72%** | possible with the recommended changes, applied in order: 1,072 kWh saved |
| **5 days** | of anomalies caught, including a retry loop |
| **≈ 7,900 km** | the same energy in an electric car |

And on a real ServiceNow instance (Live, read-only):

| | |
|---|---|
| **20,424** | Now Assist model calls in 90 days, 108 M tokens, ≈ 14 kWh estimated |
| **44** | AI agents with 1,555 runs, scored on E, S and G |
| **43%** | of one orchestrator's steps fail or are cancelled: work done for nothing |
| **≈ 2 Wh** | what one *Ask the data* question costs; Sync uses no AI at all |

---

## The pages

A rail on the left takes you through the story, then to the tools.

### Overview
One sentence says what matters: *ServiceNow uses 81% of the energy. The plan cuts 72%.* Below it:

- the 90-day total, everyday equivalents and four key figures, then **Our own footprint**;
- **Live agents**: the real ServiceNow skills and oceanv2 agents, grouped by app, with model and status;
- the ServiceNow footprint (53,000 articles, 9,000 duplicates, 2M+ incidents), the share by platform and the anomalies found.

The green **Sync** button next to *See the plan* reads ServiceNow again when you press it and shows the last update. There is no automatic schedule.

**Our own footprint**, just below the key figures, answers the obvious question, *how much does the tool that watches AI use itself?* Sync runs no model. One *Ask the data* question is about 2 Wh, one *How to improve* suggestion about 0.15 Wh, and the card counts this visit's Claude calls as you go, with tips to keep it low.

![Our own footprint](docs/img/own-footprint.png)

![Live agents](docs/img/live-agents.png)

### Agents
Every agent on one page: status, source (Demo or Live), region, last activity and energy. Then daily energy with anomalies marked, Wh per request, a weekly heatmap, the live oceanv2 pilot, and the ServiceNow live cards described [below](#works-with-real-servicenow-data).

![Agents](docs/img/agents.png)

### Savings plan
The path from today to the optimized level, one step at a time, with no double counting: route simple requests to a small model, process only changed incidents, retire duplicate articles, cap retries, and more. Each recommendation comes with its effort and confidence.

![Savings plan](docs/img/savings.png)

### Report
Energy and emissions by region, and the ESRS E1 datapoints the dashboard can feed (with separate, annualized rows for the ServiceNow live usage): E1-5 energy and renewable share, E1-6 Scope 3 category 1 (location- and market-based), E1-3 actions, E1-4 targets. One click copies the table as CSV or downloads it, in the published page too. The provider energy mix shows what ServiceNow, AWS and Microsoft report about their electricity, and the energy model card puts the same tokens through EcoLogits. The methodology and its sources are here too.

![Report](docs/img/report.png)

### Simulator
Ask "what if": retire the duplicate articles, fix the retry loop, move to smaller models, change volumes or the hosting region. Results update as you drag, against today's data. Copy the matching commands to run the same scenario with the scripts.

![Simulator](docs/img/simulator.png)

### Import CSV
Drop in usage exports from ServiceNow, the simulator or any platform. The page checks every row, shows what would change per agent, and can show the result in the dashboard for this visit. Nothing is saved until you run the import script.

![Import CSV](docs/img/import.png)

---

## Works with real ServiceNow data

The demo fleet tells the story; these cards show it works on a real instance. They read the Now Assist logs through the ServiceNow REST API, **read-only and aggregates only**: counts, sums and averages, never prompts, responses, users or records. They never enter the simulated totals.

**ServiceNow live** shows real model calls and tokens over 90 days, with the energy estimated from tokens, per model and hosting provider. **Quality and trends** adds failed calls, response time, agent runs and user acceptance against the previous period, tokens per month and agent steps by type.

![ServiceNow live and quality](docs/img/servicenow.png)

**AI assets · ESG** scores every skill and every AI agent on Environmental, Social and Governance and gives it a status: Good, Watch or Act. Select one for **How to improve**: up to five actions from Claude, built from the KPIs alone, each with its pillar, impact, effort and evidence. Copy them as an action plan. Without Claude (locally) the page falls back to rule-based suggestions and says so.

![AI assets · ESG](docs/img/esg.png)

Switch to **Agents** to see each AI agent's runs, terminated runs and failed steps. Model calls almost never fail on the instance, but some agents throw away a large share of their steps: one orchestrator loses 43% of them, which is work done and paid for in energy with no result.

![AI agents · ESG](docs/img/esg-agents.png)

Every ServiceNow figure has a definition and a source field on **Report**, under **KPI definitions**.

![KPI definitions](docs/img/kpi-definitions.png)

The same skills appear across the dashboard:

- in **All agents**, as Live rows (the six biggest skills, the rest grouped);
- on **Report**, as their own annualized ESRS E1 rows;
- in **Import CSV**, as a plain usage CSV, the format any platform can export.

How to connect an instance: [Connect ServiceNow](#connect-servicenow).

---

## Built for the demo

- **Ask the data.** An assistant that answers from the dashboard's own numbers: where a figure comes from, how it is calculated, what ESRS E1 asks for. Every card has an *Ask about this* button. It sends only the ten largest skills and agents, which keeps each question at about 2 Wh.
- **Our own footprint.** The dashboard estimates its own AI use the same way it estimates everyone else's.
- **Present.** One click turns the page into slides: Overview, Agents, Savings plan, Report. Use the arrow keys or a clicker, and Esc to exit.
- **Light and dark.** Follows the system, or switch from the rail.
- **Honest numbers.** One number format everywhere, each figure shown once, and grey placeholders while data loads.

---

## Run it

```bash
npm start
```

Open http://localhost:8080. There is no build step, but the page fetches `data/*.json`, so open it through the server, not as a file.

`npm start` runs `scripts/serve.py`, a small local server on 127.0.0.1 only. It also answers the **Sync** button on Overview by running the ServiceNow import. It never commits, pushes or publishes anything.

**All you need is Python 3 and a browser.** No npm packages; d3 is included in `vendor/`. Without Node, run `python3 scripts/serve.py`, or a plain server (everything works except Sync):

| System | Command |
|---|---|
| macOS, Linux | `python3 -m http.server 8080` |
| Windows | `py -m http.server 8080` (install Python from python.org first) |

To check that a copy is complete, run `python3 scripts/check-site.py` (on Windows `py scripts/check-site.py`).

The published version is a single page built with `npm run build:artifact` (`dist/artifact.html`). The assistant works there, through the viewer's Claude account. It does not work locally.

---

## Bring your own data

All platforms share one CSV format: one row per day and agent, with calls, tokens, cost, model class and region. See [docs/usage-csv.md](docs/usage-csv.md).

```bash
python3 scripts/simulate-servicenow.py --duplicates 0 --out data/import/sn-scenario.csv   # a scenario
python3 scripts/import-usage.py data/import/sn-scenario.csv                              # preview
python3 scripts/import-usage.py data/import/sn-scenario.csv --apply                      # write data/
```

The agents in the CSV replace their rows; the others stay. Without `--apply` nothing changes. To refresh the live oceanv2 agents, start their local database and run `python3 scripts/import-oceanv2.py`.

### Connect ServiceNow

Two ways, both read-only and aggregates only: daily sums of calls and tokens per skill and model, plus status, response time and feedback counts. No prompts, responses, users or records.

```bash
# once: store the integration user's password in the macOS Keychain (you type it, it is not shown)
security add-generic-password -s greenlight-servicenow -a greenlight.reader -w
python3 scripts/servicenow-check.py --instance <instance> --user greenlight.reader     # test the connection

# direct: write data/servicenow-live.json and data/servicenow-summary.json (ServiceNow live, quality, ESG)
python3 scripts/import-servicenow.py --instance <instance> --user greenlight.reader
# import: also export the same usage as a usage CSV, for the Import CSV tab or import-usage.py
python3 scripts/import-servicenow.py --instance <instance> --user greenlight.reader --csv data/import/servicenow-live.csv
```

The user needs read access to `sys_gen_ai_log_metadata`, and for agent runs `sn_aia_execution_plan` and `sn_aia_execution_task` (for example the `snc_read_only` role plus web service access). `--days 90` sets the period; `--region` the hosting region, EU-West by default because the instance does not expose it. With `npm start` running, the **Sync** button does the direct import for you.

---

## Methodology

- **Energy** = (input + output tokens) × Wh per 1,000 tokens for the model class (large 0.16, medium 0.065, small 0.053) × PUE 1.2. The simulated average is about 0.32 Wh per request, between the figures published by Google (0.24 Wh) and OpenAI (0.34 Wh). See [docs/energy-coefficients.md](docs/energy-coefficients.md).
- **EcoLogits** puts the same tokens through the EcoLogits inference method (GPU energy from active parameters, plus server overhead): about 6,560 kWh, 4.4× the baseline, mostly because it assumes a GPT-4-Turbo-class model for the large class. `scripts/energy-coefficients.py` writes both sets to `data/coefficients.json`; `import-usage.py --energy-model ecologits` imports real usage with it.
- **Emissions** = kWh × grid intensity of the hosting region: EU-West 250, EU-North 40, US-East 380 g CO₂e/kWh.
- **Market-based and renewable share** come from the providers' 2025 reports (`data/providers.json`): ServiceNow 100% renewable; AWS and Microsoft match 100% of their electricity, with market-based Scope 2 at 17% and 23% of location-based. Market-based CO₂e = location-based × that ratio. These are annual, company-wide figures, not customer-specific.
- **ServiceNow live**: calls and tokens (prompt, response, reasoning) are real, from the Generative AI log; energy uses the baseline coefficients with a model class set from each model's name; the region is assumed EU-West.
- **ESG scores**: a published rule set, not a standard. Skills: waste = tokens of failed, rejected or cancelled calls; E from waste, energy per call and model size; S = acceptance rate (10+ ratings); G from rating coverage, failures, and owner / EU AI Act risk not being recorded. Agents: E = 100 − 2 × failed-step %; no S, as runs carry no feedback; G from terminated runs and owner / risk. Status = the lowest score (Good ≥ 70, Watch ≥ 50, Act). Rules and KPI definitions on the Report page.
- **Live agents** (oceanv2): calls, tokens and cost are logged; energy is estimated from output tokens (1.5 Wh per 1,000, large class) and shown in Wh, apart from the simulated totals.
- **ESRS E1**: AI services run in the providers' data centres, so they count as Scope 3, category 1 (purchased services). Annual values scale the 90 days by 365/90.
- **Our own footprint**: Claude calls are counted in the page (nothing stored); tokens ≈ text length ÷ 3.5, priced with the large-model baseline × PUE 1.2. Sync reads aggregates and runs no model.
- **Equivalents**: an EU home uses about 3,600 kWh of electricity a year (ODYSSEE-MURE); an electric car about 19 kWh per 100 km in real driving (ICCT).
- **Savings** are scenario assumptions, not measurements. Validate them with real usage before quoting them.

---

## Inside

| Path | What it is |
|---|---|
| `index.html` | The page: rail, Overview, Agents, Savings plan, Report, Simulator, Import CSV, assistant |
| `src/dashboard.js` | Calculations (`dash.calc`) and charts (`dash.draw`), with d3 v7 |
| `src/assets.js` | ServiceNow quality, trends and the AI assets · ESG view (skills and agents) with How to improve |
| `src/simulator.js` · `src/importer.js` | The Simulator and Import CSV tabs |
| `src/tabs.js` | Navigation rail, presentation mode, *Ask about this*, theme, loading state |
| `src/assistant.js` | *Ask the data*, on the Claude artifact runtime |
| `src/dash-runtime.js` | A small stand-in for the Claude dashboard `dash` API |
| `src/theme.css` · `src/dashboard.css` | Colour tokens and Apple-style components |
| `data/` | Daily usage, totals, recommendations, ServiceNow volumes, regions, energy models, provider mix, oceanv2 usage |
| `scripts/` | Local server with Sync (`serve.py`), simulator, CSV import, ServiceNow import and check, energy coefficients, oceanv2 import, artifact build, site check |
| `docs/` | CSV format, demo script, deck figures, energy coefficients, screenshots |
| `apm.yml` · `.apm/skills/greenlight-dimmer/` | The APM skill: instructions, estimator script, methodology, reduction levers |

Charts keep their `data-source` and `data-field` marks, so the page can move back into a Claude dashboard.

---

## Business case

€130k to build, €12k a month to run, €10k per new agent. Break-even in month 12; +€548k net after three years with twelve more agents, at five times the simulated volume. A planning scenario, not a quote.

## What's next

1. Done for one instance: ServiceNow live reads Now Assist usage, quality and ESG through the REST Aggregate API, refreshed with Sync. Next: map skills to the demo agents (KB AI, LEAP, Duplicate Incidents) and record owner and EU AI Act risk per skill.
2. With real token counts and model sizes, make EcoLogits the default in `data/coefficients.json`.
3. Replace the providers' company-wide figures with customer-specific ones (AWS, Azure and Google carbon footprint tools).
