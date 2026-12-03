#!/usr/bin/env python3
"""GreenLight Dimmer estimator: energy, CO2e, anomalies and ESRS E1 datapoints for AI agents,
from a usage CSV (one row per day and agent). Standard library only.

Usage:
  python3 estimate.py usage.csv                      # Markdown report
  python3 estimate.py usage.csv --energy-model ecologits
  python3 estimate.py usage.csv --json               # machine-readable

CSV columns (header names, any order):
  required  date (YYYY-MM-DD), agent, platform, calls, tokens_in, tokens_out
  optional  model_class (large|medium|small, default large), region (default EU-West),
            retries, cost_eur, model, source

Every figure is an ESTIMATE from tokens, never a measurement. See references/methodology.md.
"""
import argparse, csv, json, statistics, sys
from collections import defaultdict
from datetime import date

PUE = 1.2
# Wh per 1,000 tokens before PUE.
ENERGY_MODELS = {
    # input + output tokens; fitted so the average request is ~0.32 Wh (Google 0.24, OpenAI 0.34)
    "baseline": {"basis": "all", "wh_per_1k": {"large": 0.16, "medium": 0.065, "small": 0.053}},
    # output tokens; EcoLogits LLM inference method, H100 servers, batch 64:
    # large = GPT-4-Turbo class (880B total / 176B active, 32 GPUs), medium = 70B, small = 8B
    "ecologits": {"basis": "output", "wh_per_1k": {"large": 7.8199, "medium": 0.5481, "small": 0.0742}},
}
# Location-based grid intensity, g CO2e per kWh.
REGIONS = {"EU-West": 250, "EU-North": 40, "US-East": 380}
# What each hosting provider reports (2025): renewable share (annual matching) and
# market-based / location-based Scope 2 ratio. Platform name -> provider.
PROVIDERS = {
    "ServiceNow": ("ServiceNow data centres", 100, 0.0),
    "Claude": ("AWS", 100, 0.171),
    "Anthropic": ("AWS", 100, 0.171),
    "GPT": ("Microsoft Azure", 100, 0.225),
    "OpenAI": ("Microsoft Azure", 100, 0.225),
    "Copilot": ("Microsoft Azure", 100, 0.225),
    "Gemini": ("Google Cloud", 100, 0.186),
}


def fail(msg):
    sys.exit("estimate: " + msg)


def read(path, model):
    m = ENERGY_MODELS[model]
    rows = []
    with open(path, newline="", encoding="utf-8-sig") as f:
        rd = csv.DictReader(f)
        need = {"date", "agent", "platform", "calls", "tokens_in", "tokens_out"}
        miss = need - set(rd.fieldnames or [])
        if miss:
            fail(f"{path}: missing columns {', '.join(sorted(miss))}")
        for n, r in enumerate(rd, start=2):
            try:
                d = date.fromisoformat(r["date"].strip())
                calls, t_in, t_out = (int(float(r[k])) for k in ("calls", "tokens_in", "tokens_out"))
                retries = int(float(r.get("retries") or 0))
                cost = float(r.get("cost_eur") or 0)
            except ValueError as e:
                fail(f"{path} line {n}: {e}")
            cls = (r.get("model_class") or "large").strip().lower()
            if cls not in m["wh_per_1k"]:
                fail(f"{path} line {n}: model_class must be large, medium or small")
            region = (r.get("region") or "EU-West").strip()
            if region not in REGIONS:
                fail(f"{path} line {n}: unknown region {region!r} (known: {', '.join(REGIONS)})")
            tokens = t_out if m["basis"] == "output" else t_in + t_out
            kwh = tokens / 1000 * m["wh_per_1k"][cls] * PUE / 1000
            rows.append({"date": d, "agent": r["agent"].strip(), "platform": r["platform"].strip(),
                         "calls": calls, "retries": retries, "kwh": kwh, "cost_eur": cost,
                         "co2_kg": kwh * REGIONS[region] / 1000, "region": region, "class": cls})
    if not rows:
        fail(f"{path}: no rows")
    return rows


def analyse(rows, model):
    days = sorted({r["date"] for r in rows})
    n_days = len(days)
    agents = defaultdict(lambda: {"kwh": 0.0, "co2_kg": 0.0, "calls": 0, "retries": 0, "cost_eur": 0.0, "platform": ""})
    for r in rows:
        a = agents[r["agent"]]
        for k in ("kwh", "co2_kg", "calls", "retries", "cost_eur"):
            a[k] += r[k]
        a["platform"] = r["platform"]
    total_kwh = sum(a["kwh"] for a in agents.values())
    total_co2 = sum(a["co2_kg"] for a in agents.values())
    calls = sum(a["calls"] for a in agents.values())

    # Anomalies: a day above 2x the agent's median, weekdays and weekends compared separately.
    groups = defaultdict(list)
    for r in rows:
        groups[(r["agent"], r["date"].weekday() >= 5)].append(r["kwh"])
    med = {k: statistics.median(v) for k, v in groups.items()}
    anomalies = [{"agent": r["agent"], "date": r["date"].isoformat(), "kwh": round(r["kwh"], 3),
                  "normal": round(med[(r["agent"], r["date"].weekday() >= 5)], 3),
                  "ratio": round(r["kwh"] / med[(r["agent"], r["date"].weekday() >= 5)], 1)}
                 for r in rows if med[(r["agent"], r["date"].weekday() >= 5)] > 0
                 and r["kwh"] > 2 * med[(r["agent"], r["date"].weekday() >= 5)]]

    # Provider mix: market-based CO2e and renewable share, where the platform is known.
    by_platform = defaultdict(lambda: {"kwh": 0.0, "co2_kg": 0.0})
    for a in agents.values():
        by_platform[a["platform"]]["kwh"] += a["kwh"]
        by_platform[a["platform"]]["co2_kg"] += a["co2_kg"]
    known = {p: v for p, v in by_platform.items() if p in PROVIDERS}
    full = len(known) == len(by_platform)
    market = sum(v["co2_kg"] * PROVIDERS[p][2] for p, v in known.items())
    renewable = sum(v["kwh"] * PROVIDERS[p][1] / 100 for p, v in known.items())
    ann = 365 / n_days

    esrs = [
        ("E1-5", f"Energy used by AI services, {n_days} days", total_kwh / 1000, "MWh", "Estimated"),
        ("E1-5", "Energy, annualized run-rate", total_kwh / 1000 * ann, "MWh", "Estimated"),
        ("E1-5", "Share from renewable sources", renewable / total_kwh * 100 if full and total_kwh else None, "%", "Provider reports" if full else "Needs provider data"),
        ("E1-6", f"Scope 3 Cat. 1 GHG, location-based, {n_days} days", total_co2 / 1000, "t CO2e", "Estimated"),
        ("E1-6", "Scope 3 Cat. 1 GHG, annualized", total_co2 / 1000 * ann, "t CO2e", "Estimated"),
        ("E1-6", f"Scope 3 Cat. 1 GHG, market-based, {n_days} days", market / 1000 if full else None, "t CO2e", "Provider reports" if full else "Needs provider data"),
        ("E1-6", "Emissions per 1,000 AI requests", total_co2 * 1000 / calls * 1000 if calls else None, "g CO2e", "Estimated"),
    ]
    return {
        "energy_model": model, "period": [days[0].isoformat(), days[-1].isoformat()], "days": n_days,
        "total_kwh": total_kwh, "total_co2_kg": total_co2, "calls": calls,
        "agents": sorted(({"agent": k, **v, "share_pct": v["kwh"] / total_kwh * 100 if total_kwh else 0,
                           "wh_per_call": v["kwh"] * 1000 / v["calls"] if v["calls"] else 0,
                           "retry_pct": v["retries"] / v["calls"] * 100 if v["calls"] else 0}
                          for k, v in agents.items()), key=lambda a: -a["kwh"]),
        "anomalies": sorted(anomalies, key=lambda a: a["date"]),
        "esrs_e1": [{"ref": r, "datapoint": d, "value": v, "unit": u, "basis": b} for r, d, v, u, b in esrs],
        "unknown_platforms": sorted(set(by_platform) - set(PROVIDERS)),
    }


def fmt(v, dp=1):
    return "—" if v is None else f"{v:,.{dp}f}"


def markdown(res):
    out = [f"# AI energy estimate · {res['period'][0]} to {res['period'][1]} ({res['days']} days)",
           "", f"Energy model: **{res['energy_model']}**, PUE {PUE}. Estimates from tokens, not measurements.", "",
           f"**{fmt(res['total_kwh'], 0)} kWh** · **{fmt(res['total_co2_kg'], 0)} kg CO2e** (location-based) · {res['calls']:,} calls", "",
           "## Agents", "", "| Agent | Platform | kWh | Share | Wh / call | Retries | kg CO2e |", "|---|---|---:|---:|---:|---:|---:|"]
    for a in res["agents"]:
        out.append(f"| {a['agent']} | {a['platform']} | {fmt(a['kwh'])} | {fmt(a['share_pct'], 0)}% | {fmt(a['wh_per_call'], 2)} | {fmt(a['retry_pct'])}% | {fmt(a['co2_kg'])} |")
    out += ["", "## Anomalies (days above 2× the agent's median)", ""]
    if res["anomalies"]:
        out += ["| Agent | Date | kWh | Normal | × |", "|---|---|---:|---:|---:|"]
        out += [f"| {a['agent']} | {a['date']} | {a['kwh']} | {a['normal']} | {a['ratio']} |" for a in res["anomalies"]]
    else:
        out.append("None found.")
    out += ["", "## ESRS E1 datapoints (Scope 3 Cat. 1, purchased services)", "", "| ESRS | Datapoint | Value | Unit | Basis |", "|---|---|---:|---|---|"]
    out += [f"| {e['ref']} | {e['datapoint']} | {fmt(e['value'], 2)} | {e['unit']} | {e['basis']} |" for e in res["esrs_e1"]]
    if res["unknown_platforms"]:
        out += ["", f"No provider data for: {', '.join(res['unknown_platforms'])}. Add them to PROVIDERS to fill the market-based rows."]
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv", nargs="+")
    ap.add_argument("--energy-model", choices=sorted(ENERGY_MODELS), default="baseline")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    rows = [r for p in a.csv for r in read(p, a.energy_model)]
    res = analyse(rows, a.energy_model)
    print(json.dumps(res, indent=1, default=str) if a.json else markdown(res))


if __name__ == "__main__":
    main()
