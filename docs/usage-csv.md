# Usage CSV: one format for ServiceNow and the other platforms

The dashboard imports AI usage from CSV files in one common format. It reads three kinds of source the same way:

1. **The ServiceNow simulator** (`scripts/simulate-servicenow.py`), for tests, demos and scenarios.
2. **ServiceNow**: read straight from the instance with `scripts/import-servicenow.py --csv` (see the end of this page), or a report on the AI usage logs, exported as CSV and renamed to these columns.
3. **Other platforms** (OpenAI, Copilot, billing exports), once mapped to the same columns.

## Columns

One row per **day and agent**.

| Column | Required | Meaning |
|---|---|---|
| `date` | yes | Day, `YYYY-MM-DD` |
| `agent` | yes | Agent name as shown in the dashboard, e.g. `ServiceNow KB AI` |
| `platform` | yes | `ServiceNow`, `Claude`, `GPT`, `Copilot`… |
| `calls` | yes | Model calls that day, retries included |
| `tokens_in` | yes | Input tokens that day |
| `tokens_out` | yes | Output tokens that day |
| `retries` | no | Calls repeated after an error (default 0) |
| `cost_eur` | no | Cost that day in EUR (default 0) |
| `model` | no | Model id, for reference |
| `model_class` | no | `large`, `medium` or `small`; sets the energy coefficient (default `large`, or `--model-class`) |
| `region` | no | `EU-West`, `EU-North` or `US-East` (`data/regions.json`); sets the grid intensity (default `EU-West`, or `--region`) |
| `source` | no | Free text, e.g. `simulated` or `servicenow-export`; ignored by the import |

Example:

```csv
date,agent,platform,model,model_class,calls,retries,tokens_in,tokens_out,cost_eur,region,source
2026-11-20,ServiceNow KB AI,ServiceNow,now-llm-large,large,13870,416,45700000,6420000,214.1,EU-West,servicenow-export
```

If ServiceNow logs only the number of requests and not tokens, fill `tokens_in` and `tokens_out` with requests × an average per request (for example 3,300 in and 460 out for KB AI) and set `source` to say so. The figures are then an estimate.

## Energy model used by the import

- kWh = (tokens_in + tokens_out) / 1000 × Wh per 1k tokens × PUE 1.2 / 1000
- Wh per 1k tokens, by model class: large 0.16, medium 0.065, small 0.053. These are fitted to the dashboard's existing simulated data, so imported and existing agents compare like for like.
- CO₂e = kWh × grid intensity of the row's region.

The oceanv2 import (`scripts/import-oceanv2.py`) estimates from output tokens instead, because oceanv2 logs little uncached input. See `docs/energy-coefficients.md` for how these compare with published figures.

## Simulator

```bash
python3 scripts/simulate-servicenow.py                    # baseline → data/import/servicenow-simulated.csv
```

The defaults are calibrated to today's simulated ServiceNow data: same 90 days, similar calls and tokens per call, the same retry loop in Duplicate Incidents (24–28 October). A baseline run lands within about 1% of the current total.

Scenario parameters (run with `--help` for all of them):

| Parameter | Default | Effect |
|---|---|---|
| `--articles`, `--duplicates` | 53,000 / 9,000 | Duplicates add redundant context to each KB AI answer |
| `--kb-queries` | 13,870 | KB AI questions per weekday |
| `--incidents`, `--leap-rescan` | 2,000,000 / 1.24% | How many incidents LEAP re-reads each weekday |
| `--new-incidents` | 17,000 | New incidents checked for duplicates per weekday |
| `--kb-model`, `--leap-model`, `--dup-model` | large / medium / small | Model class per agent |
| `--retry-loop`, `--no-retry-loop` | `2026-10-24:5` | Inject or remove the retry loop |
| `--start`, `--end`, `--seed`, `--region` | dashboard period, 42, EU-West | Period, randomness, hosting region |

The simulator also writes `<name>.scale.json` with the articles, duplicates and incidents, so the import updates the ServiceNow footprint tiles.

Example: retiring all 9,000 duplicate articles and fixing the retry loop lowers ServiceNow KB AI by about 13% and the 90-day total from 1,493 to about 1,390 kWh.

## Import

```bash
python3 scripts/import-usage.py data/import/servicenow-simulated.csv           # preview: old vs new per agent
python3 scripts/import-usage.py data/import/servicenow-simulated.csv --apply   # write the data files
```

- The agents in the CSV **replace** their rows in `data/daily.json`; all other agents stay as they are.
- `data/totals.json` is recomputed; each replaced agent's savings in `data/recs.json` are scaled to its new energy, so the saving percentages stay the same.
- **Without `--apply` nothing is written.** The deck's key figures (1,493 kWh, 81%, −72%…) come from today's data: after an `--apply`, update them in `CLAUDE.md` and the deck, or revert with `git checkout data/`.
- Known limit: recommendations are scaled, not recomputed. A scenario with no duplicates still shows the "merge or retire duplicate KB articles" saving, scaled down.

## Reading a real ServiceNow instance

`scripts/import-servicenow.py` reads Now Assist usage straight from an instance, read-only, and can write this same CSV:

```bash
python3 scripts/servicenow-check.py --instance <instance> --user <integration user>      # connection and AI tables
python3 scripts/import-servicenow.py --instance <instance> --user <integration user> --csv data/import/servicenow-live.csv
```

- **Source:** the Generative AI log, `sys_gen_ai_log_metadata` (fields `model_name`, `skill_config_id`, `prompt_token_count`, `response_token_count`, `reasoning_token_count`, `sys_created_on`), through the REST Aggregate API (`/api/now/stats/<table>`): one request per day, grouped by skill and model. Only counts and sums are read; no prompts, responses, users or records.
- **Access:** a read-only integration user (for example `snc_read_only` plus web service access), Basic auth. The password is read from the macOS Keychain (service `greenlight-servicenow`), never from the command line or a file.
- **Also read** (aggregates only): `status`, `time_taken` and `feedback` from the same log, and run state and step type from `sn_aia_execution_plan` / `sn_aia_execution_task` (also per agent), for `data/servicenow-summary.json` (quality tiles, monthly tokens, ESG scores).
- **Outputs:** `data/servicenow-live.json` (one row per day, skill and model) feeds the "ServiceNow live" card on the Agents page, apart from the simulated fleet. With `--csv`, the same usage is written in this format: the top skills (`--top-skills 6`) become agents named `SN live · <skill>`, the rest are grouped as "Other skills", and each row takes the model class of the model with the most tokens that day.
- **Mapping:** reasoning tokens count as output. Model class from the model name (frontier models large; open 100B-class, NowLLM and Apriel models medium; mini, flash, small and rerankers small; unknown names large). Provider from the name too (GPT on Azure, Gemini and Gemma on Google, Claude on AWS, the rest on ServiceNow), for market-based CO₂e.
- **Region:** an instance does not expose its data centre, and its internal 10.x address says nothing about location. EU-West is assumed; set `--region` when you know it.
