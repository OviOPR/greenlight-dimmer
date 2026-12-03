# GreenLight Dimmer

### Turn AI down, not off.

GreenLight Dimmer shows how much energy your AI agents use, where it goes, and how to cut it, without switching anything off. It follows each agent from the tokens it processes to the kilowatt-hours and CO₂e they cost, finds the waste, and ranks what to change. It also prepares the numbers for ESRS E1 climate reporting.

Built by Capgemini Engineering for the AI Hackathon 2026. ESG, with the emphasis on **E**.

![Overview](docs/img/overview.png)

> **About the data.** The fleet of 7 agents ("Demo") is simulated over 90 days, and its dates move forward when the page opens by whole weeks, so the period ends in the current week. The oceanv2 agents ("Live") are real usage. Energy and emissions are always estimated from tokens, never measured. See [Methodology](#methodology).

---

## At a glance

| | |
|---|---|
| **1,493 kWh** | used by 7 AI agents in 90 days |
| **81%** | of it from three ServiceNow agents |
| **−72%** | possible with the recommended changes, applied in order (1,072 kWh) |
| **5 days** | of anomalies caught, including a retry loop |
| **≈ 7,900 km** | the same energy in an electric car |

---

## The pages

A rail on the left takes you through the story, then to the tools.

### Overview
One sentence says what matters: *ServiceNow uses 81% of the energy. The plan cuts 72%.* Below it are the 90-day total, everyday equivalents, four key figures, the ServiceNow footprint (53,000 articles, 9,000 duplicates, 2M+ incidents), the share by platform and the anomalies found.

### Agents
Every agent on one page: status, data source (Demo or Live), region, last activity and energy. Daily energy with anomalies marked, Wh per request, a weekly heatmap, and the live oceanv2 pilot.

![Agents](docs/img/agents.png)

### Savings plan
The path from today to the optimized level, one step at a time, with no double counting: route simple requests to a small model, process only changed incidents, retire duplicate articles, cap retries, and more. Each recommendation comes with its effort and confidence.

![Savings plan](docs/img/savings.png)

### Report
Energy and emissions by region, and the ESRS E1 datapoints the dashboard can feed: E1-5 energy and renewable share, E1-6 Scope 3 category 1 (location- and market-based), E1-3 actions, E1-4 targets. One click copies the table as CSV. The provider energy mix shows what ServiceNow, AWS and Microsoft report about their electricity, and the energy model card puts the same tokens through EcoLogits. The methodology and its sources are here too.

![Report](docs/img/report.png)

### Simulator
Ask "what if": retire the duplicate articles, fix the retry loop, move to smaller models, change volumes or the hosting region. Results update as you drag, against today's data. Copy the matching commands to run the same scenario with the scripts.

![Simulator](docs/img/simulator.png)

### Import CSV
Drop in usage exports from ServiceNow, the simulator or any platform. The page checks every row, shows what would change per agent, and can show the result in the dashboard for this visit. Nothing is saved until you run the import script.

![Import CSV](docs/img/import.png)

---

## Built for the demo

- **Ask the data.** An assistant that answers from the dashboard's own numbers: where a figure comes from, how it is calculated, what ESRS E1 asks for. Every card has an *Ask about this* button.
- **Present.** One click turns the page into slides: Overview, Agents, Savings plan, Report. Use the arrow keys or a clicker, and Esc to exit.
- **Light and dark.** Follows the system, or switch from the rail.
- **Honest numbers.** One number format everywhere, each figure shown once, and grey placeholders while data loads.

---

## Run it

```bash
npm start
```

Open http://localhost:8080. There is no build step. The page fetches `data/*.json`, so open it through the server, not as a file.

**All you need is Python 3 and a browser.** No npm packages; d3 is included in `vendor/`. Without Node, start the same server directly from the project folder:

| System | Command |
|---|---|
| macOS, Linux | `python3 -m http.server 8080` |
| Windows | `py -m http.server 8080` (install Python from python.org first) |

To check that a copy is complete, run `python3 scripts/check-site.py` (on Windows `py scripts/check-site.py`).

The published version is a single page built with `npm run build:artifact` (`dist/artifact.html`). The assistant works there, through the viewer's Claude account. It does not work locally.

---

## Use it as an AI skill (APM)

The same method ships as an [APM](https://microsoft.github.io/apm/) skill for Claude Code, GitHub Copilot and OpenCode. Your assistant learns to estimate the energy and CO₂e of AI agents from a usage CSV, find anomalies, rank reductions and prepare ESRS E1 datapoints.

```bash
apm install https://assets.engine.capgemini.com/engine_ooprea/greenlight_dimmer
```

Add `--target claude` (or `copilot`, `opencode`) if no assistant is detected. Then ask, for example: *"How much energy did our AI agents use last quarter?"* with your usage CSV. The skill lives in `.apm/skills/greenlight-dimmer/`: instructions, the `estimate.py` script (Python 3, standard library only), the methodology, the reduction levers and a CSV template.

---

## Bring your own data

All platforms share one CSV format: one row per day and agent, with calls, tokens, cost, model class and region. See [docs/usage-csv.md](docs/usage-csv.md).

```bash
python3 scripts/simulate-servicenow.py --duplicates 0 --out data/import/sn-scenario.csv   # a scenario
python3 scripts/import-usage.py data/import/sn-scenario.csv                              # preview
python3 scripts/import-usage.py data/import/sn-scenario.csv --apply                      # write data/
```

The agents in the CSV replace their rows; the others stay. Without `--apply` nothing changes. To refresh the live oceanv2 agents, start their local database and run `python3 scripts/import-oceanv2.py`.

---

## Methodology

- **Energy** = (input + output tokens) × Wh per 1,000 tokens for the model class (large 0.16, medium 0.065, small 0.053) × PUE 1.2. The simulated average is about 0.32 Wh per request, between the figures published by Google (0.24 Wh) and OpenAI (0.34 Wh). See [docs/energy-coefficients.md](docs/energy-coefficients.md).
- **EcoLogits** puts the same tokens through the EcoLogits inference method (GPU energy from active parameters, plus server overhead): about 6,560 kWh, 4.4× the baseline, mostly because it assumes a GPT-4-Turbo-class model for the large class. `scripts/energy-coefficients.py` writes both sets to `data/coefficients.json`; `import-usage.py --energy-model ecologits` imports real usage with it.
- **Emissions** = kWh × grid intensity of the hosting region: EU-West 250, EU-North 40, US-East 380 g CO₂e/kWh.
- **Market-based and renewable share** come from the providers' 2025 reports (`data/providers.json`): ServiceNow 100% renewable; AWS and Microsoft match 100% of their electricity, with market-based Scope 2 at 17% and 23% of location-based. Market-based CO₂e = location-based × that ratio. These are annual, company-wide figures, not customer-specific.
- **Live agents** (oceanv2): calls, tokens and cost are logged; energy is estimated from output tokens (1.5 Wh per 1,000, large class) and shown in Wh, apart from the simulated totals.
- **ESRS E1**: AI services run in the providers' data centres, so they count as Scope 3, category 1 (purchased services). Annual values scale the 90 days by 365/90.
- **Equivalents**: an EU home uses about 3,600 kWh of electricity a year (ODYSSEE-MURE); an electric car about 19 kWh per 100 km in real driving (ICCT).
- **Savings** are scenario assumptions, not measurements. Validate them with real usage before quoting them.

---

## Inside

| Path | What it is |
|---|---|
| `index.html` | The page: rail, Overview, Agents, Savings plan, Report, Simulator, Import CSV, assistant |
| `src/dashboard.js` | Calculations (`dash.calc`) and charts (`dash.draw`), with d3 v7 |
| `src/simulator.js` · `src/importer.js` | The Simulator and Import CSV tabs |
| `src/tabs.js` | Navigation rail, presentation mode, *Ask about this*, theme, loading state |
| `src/assistant.js` | *Ask the data*, on the Claude artifact runtime |
| `src/dash-runtime.js` | A small stand-in for the Claude dashboard `dash` API |
| `src/theme.css` · `src/dashboard.css` | Colour tokens and Apple-style components |
| `data/` | Daily usage, totals, recommendations, ServiceNow volumes, regions, energy models, provider mix, oceanv2 usage |
| `scripts/` | Simulator, CSV import, energy coefficients, oceanv2 import, artifact build |
| `docs/` | CSV format, demo script, deck figures, energy coefficients, screenshots |
| `apm.yml` · `.apm/skills/greenlight-dimmer/` | The APM skill: instructions, estimator script, methodology, reduction levers |

Charts keep their `data-source` and `data-field` marks, so the page can move back into a Claude dashboard.

---

## Business case

€130k to build, €12k a month to run, €10k per new agent. Break-even in month 12; +€548k net after three years with twelve more agents, at five times the simulated volume. A planning scenario, not a quote.

## What's next

1. Connect ServiceNow through its REST Table API. The CSV format, simulator and import are ready.
2. With real token counts and model sizes, make EcoLogits the default in `data/coefficients.json`.
3. Replace the providers' company-wide figures with customer-specific ones (AWS, Azure and Google carbon footprint tools).
