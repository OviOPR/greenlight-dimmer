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
import argparse, base64, csv, importlib.util, json, re, sys, time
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


FAILED = {"error", "failed"}
# Feedback values ServiceNow stores on each call (an enumeration, not free text).
ACCEPTED = ("accepted", "positive")          # Accepted, Positive, SlightlyPositive…
WASTED_FEEDBACK = ("rejected", "cancelled", "negative")
TOK = "prompt_token_count,response_token_count,reasoning_token_count"
PLANS, TASKS = "sn_aia_execution_plan", "sn_aia_execution_task"


def stats(base, auth, table, query, group_by=None, sums=None, avgs=None):
    """One Aggregate API call: [(group values, count, sums, avgs)]."""
    p = {"sysparm_query": query, "sysparm_count": "true", "sysparm_display_value": "true"}
    if group_by: p["sysparm_group_by"] = group_by
    if sums: p["sysparm_sum_fields"] = sums
    if avgs: p["sysparm_avg_fields"] = avgs
    code, body = sn.get(base, auth, f"/api/now/stats/{table}", p)
    if code != 200:
        return None  # table missing or no read access: the summary leaves that part out
    res = body["result"]
    res = res if isinstance(res, list) else [res]
    f = lambda d: {k: float(v or 0) for k, v in (d or {}).items()}
    return [({x["field"]: x.get("display_value") or x.get("value") or "" for x in g.get("groupby_fields", [])},
             int(g["stats"].get("count", 0)), f(g["stats"].get("sum")), f(g["stats"].get("avg"))) for g in res]


def asset_type(skill):
    s = skill.lower()
    if skill == "No skill logged":
        return "Unlabelled calls"
    return "AI agents" if "agent" in s else "Now Assist skill"


def summary(base, auth, a, today):
    """Figures beyond energy: failures, latency, feedback, agent runs, monthly tokens.
    Aggregates only: counts, sums and averages; never prompts, responses, comments or users."""
    start = today - timedelta(days=a.days - 1)
    end = today + timedelta(days=1)
    pstart = start - timedelta(days=a.days)
    win = lambda s, e, f="sys_created_on": f"{f}>={s} 00:00:00^{f}<{e} 00:00:00"
    W, P = win(start, end), win(pstart, start)
    tok = lambda sm: sum(sm.get(k, 0) for k in TOK.split(","))

    skills = {}
    sk = lambda n: skills.setdefault(n or "No skill logged", {"skill": n or "No skill logged", "type": asset_type(n or "No skill logged"),
        "calls": 0, "failed": 0, "tokens": 0, "wasted_tokens": 0, "time_ms": 0, "feedback": {}})
    for g, n, sm, _ in stats(base, auth, TABLE, W, "skill_config_id,status", TOK) or []:
        o = sk(g.get("skill_config_id")); o["calls"] += n; o["tokens"] += tok(sm)
        if g.get("status", "").lower() in FAILED:
            o["failed"] += n; o["wasted_tokens"] += tok(sm)
    for g, n, sm, _ in stats(base, auth, TABLE, W, "skill_config_id,feedback", TOK) or []:
        fb = g.get("feedback") or ""
        if not fb: continue
        o = sk(g.get("skill_config_id")); o["feedback"][fb] = o["feedback"].get(fb, 0) + n
        if any(w in fb.lower() for w in WASTED_FEEDBACK):
            o["wasted_tokens"] += tok(sm)
    for g, n, _, av in stats(base, auth, TABLE, W, "skill_config_id", avgs="time_taken") or []:
        sk(g.get("skill_config_id"))["time_ms"] += av.get("time_taken", 0) * n
    for o in skills.values():
        given = sum(o["feedback"].values())
        acc = sum(v for k, v in o["feedback"].items() if any(w in k.lower() for w in ACCEPTED))
        o.update(feedback_given=given, accepted=acc, avg_time_ms=round(o.pop("time_ms") / o["calls"]) if o["calls"] else 0,
                 tokens=int(o["tokens"]), wasted_tokens=int(o["wasted_tokens"]))

    def period(q):
        r = stats(base, auth, TABLE, q, "status", TOK, "time_taken") or []
        calls = sum(n for _, n, _, _ in r)
        return {"calls": calls, "tokens": int(sum(tok(sm) for _, _, sm, _ in r)),
                "failed": sum(n for g, n, _, _ in r if g.get("status", "").lower() in FAILED),
                "avg_time_ms": round(sum(av.get("time_taken", 0) * n for _, n, _, av in r) / calls) if calls else 0}
    cur, prev = period(W), period(P)

    months = []
    m0 = date(today.year, today.month, 1)
    for k in range(5, -1, -1):
        y, m = divmod(m0.year * 12 + m0.month - 1 - k, 12)
        s = date(y, m + 1, 1)
        e = date(s.year + (s.month == 12), s.month % 12 + 1, 1)
        r = stats(base, auth, TABLE, win(s, e), sums=TOK) or [({}, 0, {}, {})]
        _, n, sm, _ = r[0]
        months.append({"month": s.isoformat()[:7], "calls": n, "input": int(sm.get("prompt_token_count", 0)),
                       "output": int(sm.get("response_token_count", 0)), "reasoning": int(sm.get("reasoning_token_count", 0))})

    states = lambda q: {g.get("state", "").lower(): n for g, n, _, _ in stats(base, auth, PLANS, q, "state") or []}
    sc, sp = states(W), states(P)
    by_type = {}
    for g, n, _, _ in stats(base, auth, TASKS, W, "type") or []:
        by_type[g.get("type") or "other"] = {"type": g.get("type") or "other", "tasks": n, "failed": 0}
    for g, n, _, _ in stats(base, auth, TASKS, W, "type,status") or []:
        if (g.get("status") or "").lower() in ("error", "cancelled"):
            by_type.setdefault(g.get("type") or "other", {"type": g.get("type") or "other", "tasks": 0, "failed": 0})["failed"] += n
    # Per agent: runs by state, average LLM tokens per run's calls, and steps that failed or were cancelled.
    # Grouped by the agent reference (its name); objectives, context and outputs are never read.
    per = {}
    ag = lambda n: per.setdefault(n or "No agent recorded", {"agent": n or "No agent recorded", "runs": 0, "terminated": 0,
                                                           "completed": 0, "steps": 0, "failed_steps": 0, "tok_sum": 0.0})
    for g, n, _, _ in stats(base, auth, PLANS, W, "agent,state") or []:
        o = ag(g.get("agent")); st = (g.get("state") or "").lower(); o["runs"] += n
        if st in ("terminated", "abandoned"): o["terminated"] += n
        if st == "completed": o["completed"] += n
    for g, n, _, av in stats(base, auth, PLANS, W, "agent", avgs="llm_token_avg") or []:
        ag(g.get("agent"))["tok_sum"] += av.get("llm_token_avg", 0) * n
    for g, n, _, _ in stats(base, auth, TASKS, W, "execution_plan.agent,status") or []:
        o = ag(g.get("execution_plan.agent")); o["steps"] += n
        if (g.get("status") or "").lower() in ("error", "cancelled"): o["failed_steps"] += n
    prev_runs = {g.get("agent") or "No agent recorded": n for g, n, _, _ in stats(base, auth, PLANS, P, "agent") or []}
    for o in per.values():
        o["llm_tokens_avg"] = round(o.pop("tok_sum") / o["runs"]) if o["runs"] else 0
        o["runs_prev"] = prev_runs.get(o["agent"], 0)
    agents = {"runs": sum(sc.values()), "runs_prev": sum(sp.values()),
              "terminated": sc.get("terminated", 0) + sc.get("abandoned", 0), "states": sc,
              "by_type": sorted(by_type.values(), key=lambda x: -x["tasks"]),  # step counts: step time includes waiting for people, so it is not used
              "by_agent": sorted((o for o in per.values() if o["runs"]), key=lambda x: -x["runs"])}

    fb_given = sum(o["feedback_given"] for o in skills.values())
    return {"instance": a.instance, "from": start.isoformat(), "to": today.isoformat(), "days": a.days,
            "synced_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "current": cur, "previous": prev,
            "feedback_given": fb_given, "accepted": sum(o["accepted"] for o in skills.values()),
            "months": months, "agents": agents,
            "skills": sorted(skills.values(), key=lambda o: -o["tokens"])}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--instance", required=True)
    ap.add_argument("--user", required=True)
    ap.add_argument("--days", type=int, default=90)
    ap.add_argument("--region", default="EU-West")
    ap.add_argument("--out", default="data/servicenow-live.json")
    ap.add_argument("--csv", help="also write a usage CSV for the Import CSV tab")
    ap.add_argument("--top-skills", type=int, default=6, help="skills kept as agents in the CSV; the rest are grouped")
    ap.add_argument("--summary", default="data/servicenow-summary.json",
                    help="quality, failure, feedback, agent-run and monthly figures for the KPI tiles and the ESG view")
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
    summ = summary(base, auth, a, today)
    sp = ROOT / a.summary
    sp.write_text(json.dumps([summ], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {sp.relative_to(ROOT)}: {len(summ['skills'])} skills, {len(summ['agents']['by_agent'])} agents, {summ['agents']['runs']:,} agent runs, "
          f"{len(summ['months'])} months", file=sys.stderr)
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
