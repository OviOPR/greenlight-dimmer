---
name: greenlight-dimmer
description: Estimate the energy (kWh) and emissions (CO2e) of AI agents from token usage, find anomalies and waste, propose reductions, and prepare ESRS E1 / CSRD datapoints (location- and market-based). Use when the user asks how much energy or carbon their AI agents, LLM calls or copilots use, wants to cut it, or needs AI figures for ESG, CSRD or ESRS E1 reporting.
---

# GreenLight Dimmer: turn AI down, not off

Estimate what AI agents cost in energy and emissions, show where it goes, and rank what to change, without switching anything off. Built by Capgemini Engineering (AI Hackathon 2026).

## Ground rules

- Every figure is an **estimate from tokens**, never a measurement. Say so whenever you report a number, and name the energy model used.
- Never present simulated or assumed numbers as measured. Savings are scenarios until validated with real usage.
- Emissions from AI services hosted by a provider are **Scope 3, category 1 (purchased services)**, not Scope 2.

## Workflow

1. **Get usage data.** One row per day and agent, in the CSV format of `assets/usage-template.csv`:
   `date, agent, platform, model_class, calls, retries, tokens_in, tokens_out, cost_eur, region`.
   Sources: provider billing or usage exports, ServiceNow Now Assist usage (see `references/servicenow.md` for reading it from the instance), API logs. If the user only has monthly totals, one row per month per agent is fine. Ask for the model class (large / medium / small) and hosting region if missing; the defaults are large and EU-West.
2. **Run the estimator** (Python 3, standard library only), from this skill's folder:
   ```bash
   python3 scripts/estimate.py usage.csv
   python3 scripts/estimate.py usage.csv --energy-model ecologits
   python3 scripts/estimate.py usage.csv --json
   ```
   It reports energy and CO2e per agent, share of the total, Wh per call, retry overhead, anomaly days and the ESRS E1 table.
   To show what the skill does before the user has data, run it on `assets/demo-fleet.csv`: a simulated fleet of 7 agents over 90 days, with a retry loop on purpose. Say it is simulated.
3. **Show a range, not one number.** Run both energy models. `baseline` (≈0.32 Wh per request) sits between Google's and OpenAI's published figures; `ecologits` is usually several times higher because it assumes very large models. Present the baseline as the working estimate and EcoLogits as the upper bound.
4. **Explain where the energy goes.** Lead with one sentence ("X uses N% of the energy"), then the top agents, then anomalies (days above 2× the agent's median, weekdays and weekends compared separately; a run of them usually means a retry loop).
5. **Propose reductions**, ranked by kWh saved, each with effort and confidence. See `references/reductions.md` for the usual levers and typical sizes. Apply them in order on the remaining energy so savings are not double counted.
6. **Prepare ESRS E1** only when asked: give the table from the estimator, say which rows are estimates, which come from provider reports, and which still need provider data.

## Methodology

See `references/methodology.md` for the coefficients, grid intensities, provider energy mix, the ESRS mapping and the sources. Key formulas:

- Energy (baseline) = (tokens_in + tokens_out) / 1,000 × Wh per 1k tokens (large 0.16, medium 0.065, small 0.053) × PUE 1.2
- Energy (EcoLogits) = tokens_out / 1,000 × Wh per 1k output tokens (large 7.82, medium 0.548, small 0.074) × PUE 1.2
- CO2e (location-based) = kWh × grid intensity of the hosting region (EU-West 250, EU-North 40, US-East 380 g/kWh)
- CO2e (market-based) = location-based × the provider's own market/location Scope 2 ratio

## Dashboard

The full GreenLight Dimmer dashboard (Overview, Agents, Savings plan, ESRS E1 report, Simulator, CSV import) lives in the same repository. Clone it and run `python3 -m http.server 8080`, then open http://localhost:8080.
