# Reduction levers

Apply them per agent, in this order, each on the energy left by the previous one, so savings are never counted twice. Sizes are planning assumptions from the GreenLight Dimmer scenario (7 agents, 90 days, 1,493 kWh, −72% overall); validate them on real usage before quoting.

| Lever | When it applies | Typical saving on that agent | Effort | Confidence |
|---|---|---|---|---|
| Route simple requests to a small model | Large model used for classification, short answers, routing | 40–60% | Medium | High |
| Process only new and changed items | Batch jobs that re-read a whole table (incidents, tickets) every day | 40–50% | Medium | High |
| Retire or merge duplicate content | Knowledge bases with duplicates; saving ≈ duplicate share of the corpus (e.g. 9k of 53k = 17%) | ≈ duplicate share | Medium | High |
| Re-index only changed documents | Full re-embedding or re-summarising on a schedule | 15–25% | Medium | Medium |
| Pre-filter with embeddings | Duplicate or similarity detection that calls the LLM on every pair | 50–60% | Medium | High |
| Cluster similar items before the model | Many near-identical incidents or requests | 5–10% | High | Medium |
| Trim prompt context | Prompts that grow over time (history, full files, long system prompts) | 20–30% | Low | Medium |
| Semantic cache | Repeated questions or reports | 5–15% | Low | High |
| Cap retries (backoff, max 2) | Retry share above ~5%, or anomaly days in a row | the excess retries | Low | High |
| Shift batch work to a low-carbon region or hour | Flexible batch jobs; EU-North is ~40 g/kWh vs 250–380 | CO2e only, not kWh | Low | Medium |

How to read the data for each lever:

- **Retry loop**: retry share well above the agent's usual level, and several anomaly days in a row.
- **Prompt growth**: Wh per call rising week on week with flat call volume.
- **Wrong model size**: a large model class on an agent whose output is short (tokens_out per call under ~150).
- **Full re-processing**: calls per day close to the size of the underlying table, every day.
