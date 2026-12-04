# Demo script (about 4 minutes)

**Setup:** open the dashboard before you go on stage. Use either the published artifact or `npm start` → http://localhost:8080. The local copy works offline. Pick the theme that suits the room (light mode reads better on projectors) and scroll to the top.

## 1. The hook: hero (30 s)
Point at **1,493 kWh in 90 days** and the **72% ring**.
> "Seven AI agents, 90 days. This is what they use, and almost three quarters of it can go. We don't switch AI off; we turn it down."

Say yourself, before anyone asks, that this fleet is simulated (the Agents table marks it "Demo"); the real ServiceNow data comes in step 6.

## 2. Where it goes: ServiceNow footprint (40 s)
> "81% comes from three ServiceNow agents. That's the volume: 53,000 KB articles, 9,000 of them duplicates, and over 2 million incidents in LEAP."

## 3. How we get there: path to the reduction (50 s)
Hover over the first two or three steps.
> "Each step applies to what is left after the previous one, so nothing is counted twice. Route simple requests to a small model, process only new incidents, retire duplicate articles… and we land at about 420 kWh."

## 4. Catch problems early: daily chart and anomalies (40 s)
Switch the chart to **× normal**, then point at the red dots and the 2× line.
> "Five days in a row, October 24 to 28, where Duplicate Incidents ran at almost three times its normal level. That's a retry loop, the kind of thing nobody sees in the invoice."

## 5. Report it: regions and ESRS E1 (50 s)
Scroll to **Energy and emissions by region**, then to the **ESRS E1 reporting view**.
> "90% runs in EU-West and the rest in US-East, which has the dirtiest grid. The same data becomes CSRD datapoints: energy for E1-5, Scope 3 emissions for E1-6, about 1.6 tonnes a year, and −70% CO₂e in the scenario. Empty cells are where we need data from the providers, and we say so."

Click **Copy CSV** or **Download CSV** to show the export.

## 6. It works on real ServiceNow data: direct and import (60 s)
Before going on stage, refresh it: press **Sync** in the local version, or run `python3 scripts/import-servicenow.py --instance ven07815 --user greenlight.reader --csv data/import/servicenow-live.csv`.

**Direct.** On **Overview**, the **Live agents** card lists the real ServiceNow skills and oceanv2 agents. Press the green **Sync** button next to **See the plan** (local version only; "Last update" shows when ServiceNow was last read): it reads ServiceNow again in about a minute and the cards update. Then open **Agents** and scroll to **ServiceNow live: ven07815**.
> "Everything so far was a simulated fleet. This card is not: it reads the Now Assist logs of a real ServiceNow instance through its REST API: 20,000 model calls and 108 million tokens in 90 days, by skill and by model. Only counts and tokens, no prompts and no user data. Energy is still an estimate from tokens."

The bars show where the energy goes by model and provider; energy per skill is in AI assets · ESG below. The same skills sit in the **All agents** table, marked Live, and on **Report** under **ServiceNow live** with their own annualized ESRS E1 rows.

**Quality and ESG.** Below it, **ServiceNow quality and trends** shows failures, response time, agent runs and acceptance against the previous period. In **AI assets · ESG**, pick **No skill logged** (status Act) and press **Suggest improvements**: in the published page Claude proposes the actions from the KPIs alone; copy them as an action plan. Then switch to **Agents**: *Historical Incident Resolution Orchestrator* loses 43% of its steps.
> "The model calls almost never fail. The orchestration around them does: this agent throws away four steps in ten. That's energy with no result, and nobody would see it in the logs of the model."

Every figure here has its source field on **Report → KPI definitions**.

**Import.** Open **Import CSV** and drop `data/import/servicenow-live.csv`.
> "The same data also comes in as a plain CSV, the format every platform can export. The page checks every row and shows what would change, before anything is saved."

## 7. Close: business case (20 s, from the deck)
> "€130k to build and €12k a month to run, with break-even in month 12 and +€548k net after three years at 5× today's volume."

## Likely questions
- **"How much energy does GreenLight itself use?"** Point at **Our own footprint** on Overview: Sync runs no model; one *Ask the data* question is about 2 Wh, one suggestion about 0.15 Wh, counted live for the visit. We halved the question cost by sending only the ten largest skills and agents.
- **"Are the numbers real?"** No, they are simulated. The model averages 0.32 Wh per request, between Google's published 0.24 Wh and OpenAI's 0.34 Wh. In production, the token counts come from the providers' usage APIs and the coefficients from EcoLogits or AI Energy Score.
- **"Why Scope 3?"** The models run in the providers' data centres, so for us this is a purchased service (category 1).
- **"What do you need to go live?"** The ServiceNow connector already works (read-only integration user, REST API). Next: the AI providers' usage exports, and mapping ServiceNow skills to KB AI, LEAP and Duplicate Incidents.
- **"Where is the instance hosted?"** The instance does not expose its data centre (its internal 10.x address says nothing about location), so we assume EU-West and label it; `--region` changes it.
