#!/usr/bin/env python3
"""Pull real Now Assist / Generative AI usage from a ServiceNow instance (read-only).

Two ways to use it, both shown in the demo:
  direct   writes data/servicenow-live.json, shown on its own as "ServiceNow live" in the
           Agents page; the simulated demo fleet is not touched.
  import   with --csv, also writes the same usage as a usage CSV (docs/usage-csv.md), to drop
           into the Import CSV tab or to run through scripts/import-usage.py.

What it reads: daily sums from sys_gen_ai_log_metadata through the Aggregate API, grouped by
skill and model: call count, prompt, response and reasoning tokens, errors. No prompts, no
responses, no users, no record content.

Energy and CO2e are estimates: tokens × Wh per 1k tokens of the model's class × PUE 1.2,
the same coefficients as the rest of the dashboard (data/coefficients.json, baseline).

Credentials come from the macOS Keychain (see scripts/servicenow-check.py).

Usage:
  python3 scripts/import-servicenow.py --instance ven07815 --user greenlight.reader
  python3 scripts/import-servicenow.py --instance ven07815 --user greenlight.reader --csv data/import/servicenow-live.csv
Options: --days 90 (period ending today), --region EU-West (hosting region, an assumption
unless you know it).
"""
import argparse, base64, csv, importlib.util, json, re, sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("sncheck", ROOT / "scripts/servicenow-check.py")
sn = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(sn)

TABLE = "sys_gen_ai_log_metadata"
PUE = 1.2

# Model class and hosting provider, by model name as ServiceNow logs it. First match wins.
# Classes follow the dashboard: large = frontier models, medium = mid-size / open 100B-class,
# small = mini, flash and rerankers. Unknown names count as large (the conservative choice).
MODEL_RULES = [
    (r"rerank|bge-|question_answering", "small", "ServiceNow"),
    (r"mini|small|flash|nano|haiku", "small", None),
    (r"apriel|nowllm|text2flow|gemma|gpt_oss|oss", "medium", None),
    (r".", "large", None),
]
PROVIDER_RULES = [
    (r"gpt|openai|^o\d", "Microsoft Azure"),
    (r"gemini|gemma", "Google Cloud"),
    (r"claude", "AWS"),
    (r".", "ServiceNow"),  # NowLLM, llm_generic_*, rerankers and unlabelled calls run on ServiceNow
]


def classify(model):
    m = (model or "").lower()
    cls = next(c for p, c, _ in MODEL_RULES if re.search(p, m))
    prov = next((pv for p, _, pv in MODEL_RULES if pv and re.search(p, m)), None) or \
        next(pv for p, pv in PROVIDER_RULES if re.search(p, m))
    return cls, prov


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--instance", required=True)
    ap.add_argument("--user", required=True)
    ap.add_argument("--days", type=int, default=90)
    ap.add_argument("--region", default="EU-West")
    ap.add_argument("--out", default="data/servicenow-live.json")
    ap.add_argument("--csv", help="also write a usage CSV for the Import CSV tab")
    ap.add_argument("--top-skills", type=int, default=6, help="skills kept as agents in the CSV; the rest are grouped")
    a = ap.parse_args()

    regions = {r["region"]: r["g_per_kwh"] for r in json.loads((ROOT / "data/regions.json").read_text())}
    if a.region not in regions:
        sys.exit(f"Unknown region {a.region!r}; known: {', '.join(regions)}")
    coef = json.loads((ROOT / "data/coefficients.json").read_text())
    wh = next(m for m in coef["models"] if m["id"] == "baseline")["wh_per_1k"]
    ratio = {p["provider"]: p["market_ratio"] for p in json.loads((ROOT / "data/providers.json").read_text())}
    ratio["ServiceNow"] = ratio.get("ServiceNow data centres", 0)
    ratio.setdefault("Google Cloud", 0.186)  # Alphabet FY2025: 2.82 / 15.15 Mt market/location Scope 2

    base = f"https://{a.instance}.service-now.com"
    auth = "Basic " + base64.b64encode(f"{a.user}:{sn.password(a.user)}".encode()).decode()
    today = date.today()
    rows = []
    for i in range(a.days, 0, -1):
        d = today - timedelta(days=i - 1)
        q = f"sys_created_on>={d} 00:00:00^sys_created_on<{d + timedelta(days=1)} 00:00:00"
        code, body = sn.get(base, auth, f"/api/now/stats/{TABLE}", {
            "sysparm_query": q, "sysparm_count": "true", "sysparm_display_value": "true",
            "sysparm_sum_fields": "prompt_token_count,response_token_count,reasoning_token_count",
            "sysparm_group_by": "skill_config_id,model_name"})
        if code == 401:
            sys.exit("Sign-in refused (401). Run scripts/servicenow-check.py to test the account.")
        if code != 200:
            sys.exit(f"{d}: HTTP {code} reading {TABLE}")
        for g in body.get("result", []):
            gb = {f["field"]: f.get("display_value") or f.get("value") or "" for f in g["groupby_fields"]}
            s = g["stats"]; sm = s.get("sum", {})
            num = lambda k: int(float(sm.get(k) or 0))
            model = gb.get("model_name") or "(not logged)"
            skill = gb.get("skill_config_id") or "No skill logged"
            t_in, t_out = num("prompt_token_count"), num("response_token_count") + num("reasoning_token_count")
            cls, prov = classify(model)
            kwh = (t_in + t_out) / 1000 * wh[cls] * PUE / 1000
            co2 = kwh * regions[a.region] / 1000
            rows.append({"date": d.isoformat(), "instance": a.instance, "skill": skill, "model": model, "model_class": cls,
                         "provider": prov, "region": a.region, "calls": int(s["count"]),
                         "tokens_in": t_in, "tokens_out": t_out, "kwh": round(kwh, 6),
                         "co2_kg": round(co2, 6), "co2_mkt_kg": round(co2 * ratio.get(prov, 1.0), 6)})
        print(f"\r{d}  {len(rows)} rows", end="", file=sys.stderr)
    print(file=sys.stderr)

    out = ROOT / a.out
    out.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n", encoding="utf-8")
    calls = sum(r["calls"] for r in rows); kwh = sum(r["kwh"] for r in rows)
    print(f"wrote {out.relative_to(ROOT)}: {len(rows)} rows, {calls:,} calls, "
          f"{sum(r['tokens_in'] + r['tokens_out'] for r in rows):,} tokens, {kwh:,.2f} kWh (estimated), region {a.region}")

    if a.csv:
        # The usage CSV has one row per day and agent. The top skills by tokens become agents;
        # the rest are grouped, so the Import CSV tab shows a readable list.
        tok = {}
        for r in rows:
            tok[r["skill"]] = tok.get(r["skill"], 0) + r["tokens_in"] + r["tokens_out"]
        top = set(sorted(tok, key=tok.get, reverse=True)[:a.top_skills])
        agg = {}
        for r in rows:
            k = (r["date"], r["skill"] if r["skill"] in top else "Other skills")
            o = agg.setdefault(k, {"calls": 0, "tokens_in": 0, "tokens_out": 0, "models": {}})
            o["calls"] += r["calls"]; o["tokens_in"] += r["tokens_in"]; o["tokens_out"] += r["tokens_out"]
            o["models"][r["model"]] = o["models"].get(r["model"], 0) + r["tokens_in"] + r["tokens_out"]
        p = ROOT / a.csv
        p.parent.mkdir(parents=True, exist_ok=True)
        with p.open("w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["date", "agent", "platform", "model", "model_class", "calls", "retries",
                        "tokens_in", "tokens_out", "cost_eur", "region", "source"])
            for (d, skill), o in sorted(agg.items()):
                model = max(o["models"], key=o["models"].get)  # the model with most tokens that day
                w.writerow([d, f"SN live · {skill}", "ServiceNow", model, classify(model)[0], o["calls"], 0,
                            o["tokens_in"], o["tokens_out"], 0, a.region, f"servicenow-api:{a.instance}"])
        print(f"wrote {p.relative_to(ROOT)}: {len(agg)} rows, {len(top) + 1} agents (top skills + other)")


if __name__ == "__main__":
    main()
