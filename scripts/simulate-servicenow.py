#!/usr/bin/env python3
"""ServiceNow usage simulator: writes daily AI usage for the three ServiceNow agents as a usage CSV.

The output uses the common usage format (see docs/usage-csv.md), so the same import script reads
it and a real ServiceNow export. Everything here is SIMULATED: volumes come from the parameters
below, with weekday/weekend patterns, day-to-day noise and an optional retry loop.

The defaults are calibrated to the dashboard's current simulated ServiceNow data (same period,
similar calls and tokens per call), so a default run gives figures close to today's. Change the
parameters to run scenarios, for example:

  python3 scripts/simulate-servicenow.py                                  # baseline
  python3 scripts/simulate-servicenow.py --duplicates 0 --out data/import/sn-no-duplicates.csv
  python3 scripts/simulate-servicenow.py --no-retry-loop --kb-model medium

Then preview or apply it with scripts/import-usage.py.
"""
import argparse, csv, datetime as dt, json, pathlib, random

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Simulated list prices, EUR per 1M tokens (input, output), by model class.
PRICES = {"large": (3.0, 12.0), "medium": (1.0, 2.9), "small": (1.0, 2.0)}
# Model id written in the CSV for each class (illustrative ServiceNow-hosted model names).
MODEL_IDS = {"large": "now-llm-large", "medium": "now-llm-medium", "small": "now-llm-small"}


def period_from_data():
    """The simulated period used by the dashboard today (first and last date in data/daily.json)."""
    try:
        dates = sorted({r["date"] for r in json.loads((ROOT / "data/daily.json").read_text())})
        return dates[0], dates[-1]
    except (OSError, ValueError, KeyError, IndexError):
        end = dt.date.today()
        return (end - dt.timedelta(days=89)).isoformat(), end.isoformat()


def main():
    start0, end0 = period_from_data()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--start", default=start0, help="first day, YYYY-MM-DD (default: dashboard period)")
    ap.add_argument("--end", default=end0, help="last day, YYYY-MM-DD (default: dashboard period)")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--region", default="EU-West")
    # Knowledge base (ServiceNow KB AI)
    ap.add_argument("--articles", type=int, default=53000, help="live KB articles")
    ap.add_argument("--duplicates", type=int, default=9000, help="duplicate KB articles")
    ap.add_argument("--kb-queries", type=int, default=13870, help="KB AI questions per weekday")
    ap.add_argument("--kb-model", choices=PRICES, default="large")
    # Incidents (ServiceNow LEAP)
    ap.add_argument("--incidents", type=int, default=2_000_000, help="incidents in scope")
    ap.add_argument("--leap-rescan", type=float, default=0.0124,
                    help="share of incidents LEAP re-reads each weekday (0.0124 = 1.24%%)")
    ap.add_argument("--leap-model", choices=PRICES, default="medium")
    # Duplicate detection (ServiceNow Duplicate Incidents)
    ap.add_argument("--new-incidents", type=int, default=17000, help="new incidents checked per weekday")
    ap.add_argument("--dup-model", choices=PRICES, default="small")
    ap.add_argument("--retry-loop", default="2026-10-24:5",
                    help="START:DAYS of a retry loop in Duplicate Incidents (default 2026-10-24:5)")
    ap.add_argument("--no-retry-loop", action="store_true")
    ap.add_argument("--out", default="data/import/servicenow-simulated.csv")
    a = ap.parse_args()

    rnd = random.Random(a.seed)
    noise = lambda: rnd.uniform(0.92, 1.08)
    start, end = dt.date.fromisoformat(a.start), dt.date.fromisoformat(a.end)
    loop_days = set()
    if not a.no_retry_loop and a.retry_loop:
        s, n = a.retry_loop.split(":")
        s = dt.date.fromisoformat(s)
        loop_days = {s + dt.timedelta(days=i) for i in range(int(n))}

    # Duplicates make retrieval return redundant chunks, so each KB answer reads more context.
    dup_share = a.duplicates / a.articles if a.articles else 0
    kb_in = 2820 * (1 + dup_share)  # 3,299 tokens with 9k of 53k duplicates
    agents = [
        # name, model class, weekday calls, input/call, output/call, normal retry share
        ("ServiceNow KB AI", a.kb_model, a.kb_queries, kb_in, 463, 0.030),
        ("ServiceNow LEAP", a.leap_model, a.incidents * a.leap_rescan, 2244, 306, 0.020),
        ("ServiceNow Duplicate Incidents", a.dup_model, a.new_incidents, 985, 66, 0.030),
    ]

    rows = []
    day = start
    while day <= end:
        weekend = day.weekday() >= 5
        for name, cls, base, tin, tout, retry in agents:
            calls = base * (0.35 if weekend else 1.0) * noise()
            r_share = retry * noise()
            if name.endswith("Duplicate Incidents") and day in loop_days:
                r_share = 0.55 * noise()  # failed calls are retried in a loop
                calls *= 1.8
            retries = calls * r_share
            calls = round(calls)
            retries = round(retries)
            t_in = round(calls * tin * noise())
            t_out = round(calls * tout * noise())
            p_in, p_out = PRICES[cls]
            rows.append({"date": day.isoformat(), "agent": name, "platform": "ServiceNow",
                         "model": MODEL_IDS[cls], "model_class": cls, "calls": calls, "retries": retries,
                         "tokens_in": t_in, "tokens_out": t_out,
                         "cost_eur": round((t_in * p_in + t_out * p_out) / 1e6, 2), "region": a.region,
                         "source": "simulated"})
        day += dt.timedelta(days=1)

    out = ROOT / a.out
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    # The scenario's volumes travel with the CSV so the import can update data/scale.json.
    side = out.with_suffix(".scale.json")
    side.write_text(json.dumps([
        {"item": "Live knowledge articles", "agent": "ServiceNow KB AI", "value": a.articles},
        {"item": "Duplicate articles", "agent": "ServiceNow KB AI", "value": a.duplicates},
        {"item": "Incidents in scope", "agent": "ServiceNow LEAP", "value": a.incidents},
    ]) + "\n", encoding="utf-8")
    calls = sum(r["calls"] for r in rows)
    print(f"wrote {out.relative_to(ROOT)} ({len(rows)} rows, {start} to {end}, {calls:,} calls) "
          f"and {side.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
