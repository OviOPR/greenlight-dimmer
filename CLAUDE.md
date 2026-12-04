# Project notes for Claude

- Product name: **GreenLight Dimmer** ("Turn AI down, not off."). ESG project with the emphasis on E (energy). Capgemini Engineering, AI Hackathon 2026.
- The user writes in Romanian; reply in Romanian. UI text and code comments stay in English.
- Data is simulated. Never present the numbers as measurements; the header pill shows the data period; the simulated dates roll forward at load by whole weeks so the 90 days end today or up to 6 days before, keeping weekdays and the 5 anomaly days (`dash.rollToToday`, user's choice 2026-12-03; the files keep Aug 23 – Nov 20, 2026), with no "Simulated" tag (user's choice, 2026-12-03); the simulated fleet is labelled "Demo" in the All agents table; keep the methodology section and the other "simulated" notes so the simulation stays disclosed.
- Key figures used across the deck: 1,493 kWh in 90 days; 81% from ServiceNow agents; −72% energy in the scenario (1,072 kWh); 5 anomaly days; €130k build, €12k/month run, break-even month 12, +€548k net after 3 years.
- ServiceNow live (instance ven07815, user greenlight.reader, password in the macOS Keychain service `greenlight-servicenow`): `scripts/import-servicenow.py` writes `data/servicenow-live.json` (direct, own card on Agents) and with `--csv` a usage CSV (import demo). Real dates, never rolled; region assumed EU-West. Keep it apart from the simulated fleet and its key figures. Read only aggregate counts and tokens: no prompts, responses, users or records.
- Charts follow the `dash` pattern: values come from datasets or `dash.calc`, drawing happens in `dash.draw(name, el => …)` on elements with `data-draw="name"`. Keep `data-source` / `data-field` marks so the page can be moved back into a Claude dashboard.
- Style: Apple-like, rounded cards, SF/system font, green #30D158 for savings, red for anomalies. Icon chips are neutral grey unless the colour means something. Each number appears once.
- Layout: left rail with Overview, Agents, Savings plan, Report (ESRS E1 + methodology), then the Simulator and Import CSV tools.
- Run locally with `npm start` and check both dark and light mode.
