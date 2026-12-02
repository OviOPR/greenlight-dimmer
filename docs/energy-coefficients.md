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

## Sources

- Google Cloud blog, Measuring the environmental impact of AI inference: https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference
- Google paper, arXiv 2508.15734: https://arxiv.org/html/2508.15734v1
- Sam Altman's 0.34 Wh figure, reported by DCD: https://www.datacenterdynamics.com/en/news/sam-altman-chatgpt-queries-consume-034-watt-hours-of-electricity-and-0000085-gallons-of-water/
- AI Energy Score: https://huggingface.github.io/AIEnergyScore and https://huggingface.co/blog/sasha/announcing-ai-energy-score
- EcoLogits LLM inference methodology: https://ecologits.ai/latest/methodology/llm_inference/
- EcoLogits estimate range, reported by RESET: https://en.reset.org/ecologits-estimates-resource-consumption-of-language-models/
