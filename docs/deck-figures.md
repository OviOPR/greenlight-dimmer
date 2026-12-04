# Deck figures: what is already in the deck and what the dashboard adds

All figures come from simulated data. Any slide that shows them keeps the "Simulated data" label.

## Already in the deck (unchanged, and they match the dashboard)

| Figure | Dashboard source |
|---|---|
| 1,493 kWh in 90 days | KPI "Energy, 90 days" |
| 81% from ServiceNow agents | ServiceNow footprint → Share of all energy |
| −72% energy in the scenario (1,072 kWh saved) | Hero ring and Path to the reduction |
| 5 anomaly days | KPI "Anomalies" |
| €130k build, €12k/month run, break-even month 12, +€548k net after 3 years | README → Planning scenario (not in the dashboard) |

## New in the dashboard (regions and ESRS E1)

| Figure | Value | Basis | Suggested use |
|---|---|---|---|
| Energy, annualized | ~6.1 MWh / year | Estimated | Optional. Good for scale ("about 6 MWh a year for 7 agents"). |
| Scope 3 Cat. 1 emissions, annualized | ~1.6 t CO₂e / year | Estimated (location-based) | **Add to the ESG slide.** It is the number a CSRD report asks for. |
| GHG reduction in the scenario | −70% | Scenario | **Add next to −72% energy.** It is slightly lower because the savings fall mostly in EU-West (250 g/kWh). |
| Emissions from high-carbon grids | 14% (US-East, 380 g/kWh) | Estimated | Optional. Supports the "shift batch work to EU-North" message. |
| Emissions per 1,000 requests | 85 g CO₂e | Estimated | Optional, internal metric. |
| Energy per request | ~0.32 Wh | Estimated | **Use in Q&A** if the jury asks whether the numbers are realistic: Google publishes 0.24 Wh (median Gemini prompt) and OpenAI 0.34 Wh (average ChatGPT query). See `energy-coefficients.md`. |

## ServiceNow live (real usage, estimated energy)

Read from the ServiceNow instance ven07815 with `scripts/import-servicenow.py`, Sep 6 – Dec 4, 2026. Calls and tokens are logged; energy and CO₂e are estimated, with the region assumed EU-West. Keep them apart from the simulated figures above, and refresh them before the demo (the values change as the instance is used).

| Figure | Value | Suggested use |
|---|---|---|
| Now Assist model calls, 90 days | 20,418 | **Demo / "it works on real data" slide** |
| Tokens | 108.3 M (94% input) | Same slide |
| Skills / models seen | 95 / 21 | Same slide |
| Energy | 14.05 kWh, 0.69 Wh per call | Q&A: real usage per call, close to the simulated 0.32 Wh scale |
| Emissions | 3.51 kg CO₂e location-based, 0.26 kg market-based | Optional |

## Suggested slide text (ESG / ESRS E1)

> **Ready for CSRD.** GreenLight Dimmer turns AI usage into ESRS E1 datapoints: energy (E1-5), Scope 3 category 1 emissions (E1-6), actions (E1-3) and a reduction scenario (E1-4). In the simulated 90 days: about 1.6 t CO₂e a year, and −70% CO₂e if all actions are applied.

If you add the new figures to the deck, also add them to the key figures list in `CLAUDE.md` so they stay in sync.
