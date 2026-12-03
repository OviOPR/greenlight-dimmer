# Methodology

All values are estimates from token counts. AI providers do not publish per-customer energy use.

## Energy

**Baseline** (default): kWh = (tokens_in + tokens_out) / 1,000 × Wh per 1k tokens × PUE 1.2 / 1,000

| Model class | Wh per 1k tokens (before PUE) |
|---|---|
| Large | 0.16 |
| Medium | 0.065 |
| Small | 0.053 |

These were fitted so the average request is about 0.32 Wh, between Google's published median for a Gemini text prompt (0.24 Wh, 2025) and OpenAI's average ChatGPT query (0.34 Wh, 2025).

**EcoLogits** (upper bound): kWh = tokens_out / 1,000 × Wh per 1k output tokens × PUE 1.2 / 1,000, using the EcoLogits LLM inference method: GPU energy per output token = 1.17e-6 · e^(−0.0112·64) · P_active + 4.05e-5 Wh (P in billions, batch 64), times the GPU count (1.2 × P_total × 2 bytes / 80 GB, rounded up to a power of two), plus server overhead (1.2 kW per 8 GPUs, shared by the batch).

| Model class | Representative model | GPUs | Wh per 1k output tokens |
|---|---|---|---|
| Large | GPT-4-Turbo class, 880B total / 176B active (EcoLogits estimate) | 32 | 7.82 |
| Medium | 70B dense | 4 | 0.548 |
| Small | 8B dense | 1 | 0.074 |

On the same tokens EcoLogits gives about 4–5× the baseline, almost all from the large-class size assumption.

## Emissions

- **Location-based**: kWh × grid intensity of the hosting region: EU-West 250, EU-North 40, US-East 380 g CO2e/kWh.
- **Market-based**: location-based × the provider's market/location Scope 2 ratio from its latest report.

| Platform | Provider | Renewable (annual matching) | Market / location Scope 2 | Source |
|---|---|---|---|---|
| ServiceNow | ServiceNow data centres | 100% since 2021 | 0 (carbon-neutral cloud) | servicenow.com/company/global-impact/environment.html |
| Claude | AWS | 100% | 3.74 / 21.82 Mt = 0.171 (2025) | Amazon 2025 GHG assurance, Scope 1 and 2 |
| GPT, Copilot | Microsoft Azure | 100% | 2.71 / 12.03 Mt = 0.225 (FY25) | Microsoft 2026 Environmental Data Fact Sheet |
| Gemini | Google Cloud | 100% annual (≈66% hourly CFE) | 2.82 / 15.15 Mt = 0.186 (2025) | Alphabet FY2025 assurance letter |

These are annual, company-wide figures, not customer-specific. Prefer the providers' carbon footprint tools (AWS CCFT, Azure Emissions Impact Dashboard, Google Cloud Carbon Footprint) when the user has access.

## ESRS E1 mapping

- AI services run in the providers' data centres, so their emissions are **Scope 3, category 1 (purchased goods and services)**.
- E1-5: energy (MWh) and share from renewable sources.
- E1-6: Scope 3 cat. 1, location-based and market-based; annualize a period by × 365 / days.
- E1-3: reduction actions; E1-4: targets. A savings scenario is not an adopted target.

## Anomalies

A day is an anomaly when an agent's energy is above 2× its median, with weekdays and weekends compared separately (batch agents often run less at weekends).

## Equivalents (for communication only)

- EU home: about 3,600 kWh of electricity a year, 300 kWh a month (ODYSSEE-MURE).
- Electric car: about 19 kWh per 100 km in real driving (ICCT, 18.7 kWh/100 km).
