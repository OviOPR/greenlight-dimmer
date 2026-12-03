#!/usr/bin/env python3
"""Import AI usage CSVs (the common format in docs/usage-csv.md) into the dashboard data.

Reads one or more CSV files: a ServiceNow export, the ServiceNow simulator's output, or any
platform's usage export in the same columns. For each agent found in the CSVs, its rows in
data/daily.json are REPLACED; agents not in the CSVs are kept as they are. Then it recomputes
data/totals.json, scales each agent's savings in data/recs.json to its new energy (the saving
percentages stay the same), and updates data/scale.json if the CSV has a .scale.json beside it.

By default it only PREVIEWS the change (old vs new per agent). Add --apply to write the files.
The deck's key figures come from today's data, so apply only when you mean to change them.

  python3 scripts/import-usage.py data/import/servicenow-simulated.csv           # preview
  python3 scripts/import-usage.py data/import/servicenow-simulated.csv --apply   # write

Energy is estimated, not measured:
  kWh  = (tokens_in + tokens_out) / 1000 × Wh per 1k tokens (model class) × PUE 1.2 / 1000
         With --energy-model ecologits: tokens_out / 1000 × EcoLogits Wh per 1k output tokens × PUE
         (values in data/coefficients.json, from scripts/energy-coefficients.py).
  CO2e = kWh × grid intensity of the row's region (data/regions.json)
"""
import argparse, csv, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUE = 1.2
# Wh per 1,000 tokens (input + output), before PUE. Fitted to the dashboard's existing simulated
# data (large: KB AI, Code Review, Copilot, GPT; medium: LEAP, Q&A; small: Duplicate Incidents).
WH_PER_1K = {"large": 0.16, "medium": 0.065, "small": 0.053}
OUTPUT_ONLY = False


def use_energy_model(model_id):
    """Switch WH_PER_1K to another set from data/coefficients.json (e.g. ecologits)."""
    global WH_PER_1K, OUTPUT_ONLY
    if model_id == "baseline":
        return
    coef = json.loads((ROOT / "data/coefficients.json").read_text(encoding="utf-8"))
    m = next((x for x in coef["models"] if x["id"] == model_id), None)
    if m is None:
        fail(f"unknown energy model {model_id!r}; known: {', '.join(x['id'] for x in coef['models'])}")
    WH_PER_1K, OUTPUT_ONLY = m["wh_per_1k"], m["basis"].startswith("output")
REQUIRED = ["date", "agent", "platform", "calls", "tokens_in", "tokens_out"]
DAILY_FIELDS = ["date", "agent", "platform", "calls", "retries", "tokens_in", "tokens_out", "kwh", "co2_kg", "cost_eur"]


def fail(msg):
    sys.exit("import-usage: " + msg)


def read_csv(path, regions, default_region, default_class):
    rows, warned = [], set()
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        missing = [c for c in REQUIRED if c not in (reader.fieldnames or [])]
        if missing:
            fail(f"{path}: missing columns {', '.join(missing)} (see docs/usage-csv.md)")
        for n, r in enumerate(reader, start=2):
            try:
                calls, t_in, t_out = int(float(r["calls"])), int(float(r["tokens_in"])), int(float(r["tokens_out"]))
                retries = int(float(r.get("retries") or 0))
                cost = float(r["cost_eur"]) if r.get("cost_eur") not in (None, "") else None
            except ValueError as e:
                fail(f"{path} line {n}: {e}")
            cls = (r.get("model_class") or default_class).strip().lower()
            if cls not in WH_PER_1K:
                fail(f"{path} line {n}: model_class must be one of {', '.join(WH_PER_1K)}")
            region = (r.get("region") or default_region).strip()
            if region not in regions:
                fail(f"{path} line {n}: unknown region {region!r}; known: {', '.join(regions)}")
            if cost is None and "cost" not in warned:
                print(f"note: {path} has no cost_eur; cost is recorded as 0")
                warned.add("cost")
            kwh = (t_out if OUTPUT_ONLY else t_in + t_out) / 1000 * WH_PER_1K[cls] * PUE / 1000
            rows.append({"date": r["date"].strip(), "agent": r["agent"].strip(), "platform": r["platform"].strip(),
                         "calls": calls, "retries": retries, "tokens_in": t_in, "tokens_out": t_out,
                         "kwh": round(kwh, 4), "co2_kg": round(kwh * regions[region] / 1000, 4),
                         "cost_eur": round(cost or 0, 2), "model": (r.get("model") or "").strip(),
                         "model_class": cls, "region": region})
    return rows


def totals_from(daily):
    out = {}
    for r in daily:
        t = out.setdefault(r["agent"], {"agent": r["agent"], "platform": r["platform"], "kwh": 0, "co2_kg": 0,
                                        "calls": 0, "cost_eur": 0, "retries": 0})
        for k in ("kwh", "co2_kg", "calls", "cost_eur", "retries"):
            t[k] += r[k]
    for t in out.values():
        t["kwh"], t["co2_kg"], t["cost_eur"] = round(t["kwh"], 1), round(t["co2_kg"], 1), round(t["cost_eur"], 1)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv", nargs="+", help="usage CSV file(s)")
    ap.add_argument("--apply", action="store_true", help="write the data files (default: preview only)")
    ap.add_argument("--data-dir", default="data", help="dashboard data folder (default: data)")
    ap.add_argument("--region", default="EU-West", help="region for rows without one")
    ap.add_argument("--model-class", default="large", help="model class for rows without one")
    ap.add_argument("--energy-model", default="baseline", help="coefficient set from data/coefficients.json: baseline (default) or ecologits")
    a = ap.parse_args()
    use_energy_model(a.energy_model)

    data = ROOT / a.data_dir
    load = lambda name: json.loads((data / name).read_text(encoding="utf-8"))
    regions = {r["region"]: r["g_per_kwh"] for r in load("regions.json")}
    daily, recs, scale = load("daily.json"), load("recs.json"), load("scale.json")

    new = []
    for p in a.csv:
        new += read_csv(p, regions, a.region, a.model_class)
    if not new:
        fail("the CSV files have no rows")
    agents = {r["agent"] for r in new}

    old_dates = sorted({r["date"] for r in daily})
    new_dates = sorted({r["date"] for r in new})
    if old_dates and (new_dates[0], new_dates[-1]) != (old_dates[0], old_dates[-1]):
        print(f"note: the CSV covers {new_dates[0]} to {new_dates[-1]}; the other agents cover "
              f"{old_dates[0]} to {old_dates[-1]}. Charts and 90-day totals mix both periods.")
    dupes = {(r["date"], r["agent"]) for r in new}
    if len(dupes) != len(new):
        fail("the CSV has more than one row for the same date and agent; sum them first")

    order = list(dict.fromkeys(r["agent"] for r in daily))
    order += [g for g in sorted(agents) if g not in order]
    merged = [r for r in daily if r["agent"] not in agents] + new
    merged.sort(key=lambda r: (r["date"], order.index(r["agent"])))
    merged = [{k: r.get(k) for k in DAILY_FIELDS + (["model", "region"] if r["agent"] in agents else []) if r.get(k) is not None} for r in merged]

    before, after = totals_from(daily), totals_from(merged)
    ratio = {g: (after[g]["kwh"] / before[g]["kwh"]) if g in before and before[g]["kwh"] else 1 for g in agents}
    new_recs = [dict(r, kwh_saved=round(r["kwh_saved"] * ratio[r["agent"]], 1)) if r["agent"] in agents else r for r in recs]

    new_scale = scale
    for p in a.csv:
        side = pathlib.Path(p).with_suffix(".scale.json")
        if side.exists():
            items = {s["item"]: s for s in json.loads(side.read_text(encoding="utf-8"))}
            new_scale = [items.pop(s["item"], s) for s in new_scale] + list(items.values())

    # Preview
    sb, sa = sum(t["kwh"] for t in before.values()), sum(t["kwh"] for t in after.values())
    sv_b, sv_a = sum(r["kwh_saved"] for r in recs), sum(r["kwh_saved"] for r in new_recs)
    print(f"{'Agent':34} {'kWh now':>10} {'kWh new':>10} {'change':>8}")
    for g in sorted(set(before) | set(after), key=lambda g: -after.get(g, before.get(g))["kwh"]):
        b, n = before.get(g, {}).get("kwh", 0), after.get(g, {}).get("kwh", 0)
        mark = " *" if g in agents else ""
        ch = f"{(n / b - 1) * 100:+.0f}%" if b else "new"
        print(f"{g + mark:34} {b:>10,.1f} {n:>10,.1f} {ch:>8}")
    sn = lambda t: sum(v["kwh"] for v in t.values() if v["platform"] == "ServiceNow")
    print(f"{'Total':34} {sb:>10,.1f} {sa:>10,.1f} {(sa / sb - 1) * 100:+7.0f}%")
    print(f"ServiceNow share: {sn(before) / sb * 100:.0f}% -> {sn(after) / sa * 100:.0f}%   "
          f"savings: {sv_b:,.1f} kWh ({sv_b / sb * 100:.0f}%) -> {sv_a:,.1f} kWh ({sv_a / sa * 100:.0f}%)")
    print("* replaced from the CSV")

    if not a.apply:
        print("\nPreview only. Add --apply to write data/daily.json, totals.json, recs.json and scale.json.")
        return
    keep = {g: t for g, t in after.items()}
    tot_order = [t["agent"] for t in load("totals.json")]
    tot_order += [g for g in keep if g not in tot_order]
    dump = lambda name, obj: (data / name).write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    dump("daily.json", merged)
    dump("totals.json", [keep[g] for g in tot_order if g in keep])
    dump("recs.json", new_recs)
    dump("scale.json", new_scale)
    print(f"\nWrote {a.data_dir}/daily.json, totals.json, recs.json and scale.json. "
          "Update the key figures in CLAUDE.md and the deck if they changed.")


if __name__ == "__main__":
    main()
