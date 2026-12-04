# Energy coefficients: how the simulated values compare with published figures

Status: reviewed on 2 December 2026. **The data was not changed**, so every figure in the deck stays valid.

## What the model uses today

kWh = tokens × Wh per 1k tokens (by model class) × PUE 1.2. If you work back from `data/daily.json` and `data/totals.json`, you get these values per request:

| Agent | Wh per request (incl. PUE) |
|---|---|
| Claude – Code Review | 1.64 |
| GPT – Reporting | 1.55 |
| Copilot – M365 Summaries | 0.74 |
| ServiceNow KB AI | 0.73 |
| ServiceNow LEAP | 0.20 |
| Claude – Customer Q&A | 0.20 |
| ServiceNow Duplicate Incidents | 0.07 |
| **Weighted average** | **0.32** (1,493 kWh / 4.6M requests) |

## Published reference points

| Source | Figure | Notes |
|---|---|---|
| Google, Gemini Apps (Aug 2025 paper) | 0.24 Wh median text prompt | Covers the whole serving stack. Counting only active accelerators gives 0.10 Wh. Not independently verified. |
| OpenAI / Sam Altman (Jun 2025 blog) | 0.34 Wh average ChatGPT query | No methodology was published. |
| AI Energy Score (Hugging Face) | from about 0.001 to 19 kWh per 1,000 queries | Open models measured on the same hardware. Reasoning models sit at the top of the range. |
| EcoLogits | about 1.8–7 Wh for a short prompt to a large model | Estimated from output tokens and active parameters. Ignores input length and is conservative for large closed models. |

## Conclusion

- The simulated average of **0.32 Wh per request** sits between Google's median (0.24) and OpenAI's average (0.34). So the 1,493 kWh is plausible for the request volume, but it is still not a measurement.
- Per-agent values are higher where the agent uses a large model with long context (Code Review, Reporting) and low for short classification calls (Duplicate Incidents). That matches how EcoLogits and AI Energy Score rank workloads.
- Sensitivity of the 90-day total to the average energy per request (same 4.6M requests):

  | Assumed Wh / request | 90-day total |
  |---|---|
  | 0.10 (accelerators only) | ~460 kWh |
  | 0.24 (Google median) | ~1,100 kWh |
  | **0.32 (current model)** | **1,493 kWh** |
  | 0.34 (OpenAI average) | ~1,560 kWh |
  | 1.0 | ~4,600 kWh |
  | 2.0 (reasoning-heavy) | ~9,200 kWh |

  The *percentage* savings (−72%) depend on the mix of actions, not on the absolute coefficient, so they hold across this range. The kWh and CO₂e totals scale with the coefficient.

## When to change the data

Change the coefficients once real token counts per agent and the model each agent uses are known (README step 1). At that point:
1. Use EcoLogits (Python package `ecologits`) for each provider and model, and AI Energy Score for open models, to get Wh per output token.
2. Regenerate `data/daily.json` and `data/totals.json` from the real tokens, then update the key figures in `CLAUDE.md` and in the deck.

## EcoLogits, applied (3 December 2026)

`scripts/energy-coefficients.py` computes EcoLogits values per model class and writes them to `data/coefficients.json` next to the baseline. The dashboard still uses the baseline; the Report page shows both.

| Class | Representative model | GPUs | Wh per 1k output tokens (before PUE) |
|---|---|---|---|
| Small | 8B dense | 1 | 0.074 |
| Medium | 70B dense | 4 | 0.548 |
| Large | GPT-4-Turbo class, 880B total / 176B active (EcoLogits estimate) | 32 | 7.82 |

Same tokens, 90 days: **baseline 1,493 kWh, EcoLogits ≈ 6,560 kWh (4.4×)**. The large class is 92% of the EcoLogits total, so the gap rests on the model-size assumption. To switch once real data is in: set `"default": "ecologits"` and import with `python3 scripts/import-usage.py <csv> --energy-model ecologits --apply`.

## Provider energy mix (data/providers.json)

| Platform | Provider | Renewable (annual matching) | Market / location Scope 2 |
|---|---|---|---|
| ServiceNow | ServiceNow data centres | 100% since 2021 | 0 (carbon-neutral cloud) |
| Claude | AWS | 100% | 3.74 / 21.82 Mt = 0.171 |
| GPT, Copilot | Microsoft Azure | 100% (FY25) | 2.71 / 12.03 Mt = 0.225 |

Google, the other Claude host, reports 2.82 / 15.15 Mt = 0.186 for 2025.

## Sources

- Google Cloud blog, Measuring the environmental impact of AI inference: https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference
- Google paper, arXiv 2508.15734: https://arxiv.org/html/2508.15734v1
- Sam Altman's 0.34 Wh figure, reported by DCD: https://www.datacenterdynamics.com/en/news/sam-altman-chatgpt-queries-consume-034-watt-hours-of-electricity-and-0000085-gallons-of-water/
- AI Energy Score: https://huggingface.github.io/AIEnergyScore and https://huggingface.co/blog/sasha/announcing-ai-energy-score
- EcoLogits LLM inference methodology: https://ecologits.ai/latest/methodology/llm_inference/
- EcoLogits estimate range, reported by RESET: https://en.reset.org/ecologits-estimates-resource-consumption-of-language-models/
- Amazon 2025 GHG assurance, Scope 1 and 2: https://sustainability.aboutamazon.com/2025-ghg-assurance-scope-1-2.pdf
- Microsoft 2026 Environmental Data Fact Sheet (FY25): https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/msc/documents/presentations/CSR/2026-Microsoft-Environmental-Data-Fact-Sheet-PDF.pdf
- Alphabet FY2025 environmental indicators assurance letter: https://sustainability.google/files/6b09a7cbecbf228f4d30ad089301578eb599425e/alphabet-fy2025-environmental-indicators-assurance-letter.pdf
- ServiceNow environmental sustainability: https://www.servicenow.com/company/global-impact/environment.html
- EcoLogits proprietary model estimates: https://ecologits.ai/latest/methodology/proprietary_models/

## ServiceNow live

`scripts/import-servicenow.py` uses the baseline coefficients on real ServiceNow tokens. ServiceNow logs a model name per call, not a size, so each name is mapped to a class: frontier models (gpt_large, GPT-4.1, GPT-5.x, claude_large, Gemini 2.5 Pro, llm_generic_large_v2) large; open 100B-class and NowLLM models (gpt_oss_120b, Apriel, Gemma) medium; mini, flash, small models and rerankers small; unknown names large. Reasoning tokens count as output. On ven07815 this gives about 0.69 Wh per call: the calls carry many input tokens (94% of the total), which the baseline counts in full.
