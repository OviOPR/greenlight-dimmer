# Demo script (about 4 minutes)

**Setup:** open the dashboard before you go on stage. Use either the published artifact or `npm start` → http://localhost:8080. The local copy works offline. Pick the theme that suits the room (light mode reads better on projectors) and scroll to the top.

## 1. The hook: hero (30 s)
Point at **1,493 kWh in 90 days** and the **72% ring**.
> "Seven AI agents, 90 days. This is what they use, and almost three quarters of it can go. We don't switch AI off; we turn it down."

Mention the **Simulated data** badge yourself, before anyone asks.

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

Click **Copy CSV** to show the export.

## 6. Close: business case (20 s, from the deck)
> "€130k to build and €12k a month to run, with break-even in month 12 and +€548k net after three years at 5× today's volume."

## Likely questions
- **"Are the numbers real?"** No, they are simulated. The model averages 0.32 Wh per request, between Google's published 0.24 Wh and OpenAI's 0.34 Wh. In production, the token counts come from the providers' usage APIs and the coefficients from EcoLogits or AI Energy Score.
- **"Why Scope 3?"** The models run in the providers' data centres, so for us this is a purchased service (category 1).
- **"What do you need to go live?"** Usage exports from ServiceNow and the AI providers, plus a connector, starting with KB AI, LEAP and Duplicate Incidents.
