# Project notes for Claude

- Product name: **GreenLight Dimmer** ("Turn AI down, not off."). ESG project with the emphasis on E (energy). Capgemini Engineering, AI Hackathon 2026.
- The user writes in Romanian; reply in Romanian. UI text and code comments stay in English.
- Data is simulated. Never present the numbers as measurements; keep the "Simulated data" badge and the methodology section.
- Key figures used across the deck: 1,493 kWh in 90 days; 81% from ServiceNow agents; −72% energy in the scenario (1,072 kWh); 5 anomaly days; €130k build, €12k/month run, break-even month 12, +€548k net after 3 years.
- Charts follow the `dash` pattern: values come from datasets or `dash.calc`, drawing happens in `dash.draw(name, el => …)` on elements with `data-draw="name"`. Keep `data-source` / `data-field` marks so the page can be moved back into a Claude dashboard.
- Style: Apple-like, rounded cards, SF/system font, green #30D158 for savings, red for anomalies.
- Run locally with `npm start` and check both dark and light mode.
