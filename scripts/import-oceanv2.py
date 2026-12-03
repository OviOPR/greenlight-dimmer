#!/usr/bin/env python3
"""Import real agent usage from the oceanv2 (Nereus) database into data/oceanv2.json.

oceanv2 logs every model call in public.agent_steps (tokens, cost) under a run in public.agent_runs
(agent, model, status). This script sums the model steps per day, agent and model. It sums steps,
not runs, because a parent run's cost also includes its sub-agents.

The Nereus chat assistant logs one row per question in public.chat_usage (no text, user id or IP);
it is imported as the agent "nereus-chat". Cached input tokens are imported when the database has
the 20261203000012_usage_logging migration; older databases import with cache counts of 0.

Energy is estimated, not measured:
  kWh   = output tokens × WH_PER_1K_OUT[model] / 1000 × PUE / 1000
  CO2e  = kWh × grid intensity of the region where the model is served
Output tokens are used because input is mostly served from the prompt cache, which costs far less compute
than fresh input, and older oceanv2 logs do not store cached input tokens at all.

Usage (local Supabase in Docker, the default):
  python3 scripts/import-oceanv2.py
Options:
  --container NAME   Docker container of the database (default supabase_db_ocean-intelligence)
  --region REGION    Region from data/regions.json where the model runs (default US-East)
"""
import argparse, json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUE = 1.2
# Wh per 1,000 output tokens before PUE, by model class. Large-model value matches the "large" class
# of the simulated data (Claude – Code Review ≈ 1.5 Wh / 1k output tokens); see docs/energy-coefficients.md.
WH_PER_1K_OUT = {"large": 1.5, "medium": 0.6, "small": 0.15}
MODEL_CLASS = {"claude-opus-5-5": "large", "claude-sonnet-5-5": "medium", "claude-haiku-5-5": "small"}

HAS_CACHE = """
select count(*) from information_schema.columns
where table_schema = 'public' and table_name = 'agent_steps' and column_name = 'cache_read_input_tokens'
"""
HAS_CHAT = "select to_regclass('public.chat_usage') is not null"

STEPS_SQL = """
select to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD') as date,
       r.agent_name, r.model,
       count(distinct r.id) as runs,
       count(distinct r.id) filter (where r.status not in ('succeeded', 'running')) as failed_runs,
       count(*) as calls,
       coalesce(sum(s.input_tokens), 0) as tokens_in,
       coalesce(sum(s.output_tokens), 0) as tokens_out,
       {cache_read} as cache_read,
       {cache_write} as cache_write,
       coalesce(sum(s.cost_usd), 0) as cost_usd,
       coalesce(sum(s.duration_ms), 0) as duration_ms
from public.agent_steps s
join public.agent_runs r on r.id = s.run_id
where s.kind = 'model'
group by 1, 2, 3
order by 1, 2, 3
"""

CHAT_SQL = """
select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as date,
       'nereus-chat' as agent, model,
       count(*) as runs,
       count(*) filter (where status = 'error') as failed_runs,
       coalesce(sum(model_calls), 0) as calls,
       coalesce(sum(input_tokens), 0) as tokens_in,
       coalesce(sum(output_tokens), 0) as tokens_out,
       coalesce(sum(cache_read_input_tokens), 0) as cache_read,
       coalesce(sum(cache_creation_input_tokens), 0) as cache_write,
       coalesce(sum(cost_usd), 0) as cost_usd,
       coalesce(sum(duration_ms), 0) as duration_ms
from public.chat_usage
group by 1, 2, 3
order by 1, 2, 3
"""


def query(container, sql):
    cmd = ["docker", "exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres",
           "-A", "-t", "-F", "\t", "-v", "ON_ERROR_STOP=1", "-c", sql]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        sys.exit("Could not read the oceanv2 database. Is it running? (corepack pnpm db:start in the oceanv2 folder)\n" + res.stderr.strip())
    return [line.split("\t") for line in res.stdout.splitlines() if line.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--container", default="supabase_db_ocean-intelligence")
    ap.add_argument("--region", default="US-East")
    args = ap.parse_args()

    regions = {r["region"]: r["g_per_kwh"] for r in json.loads((ROOT / "data/regions.json").read_text())}
    if args.region not in regions:
        sys.exit(f"Unknown region {args.region}; known: {', '.join(regions)}")
    g = regions[args.region]

    has_cache = query(args.container, HAS_CACHE)[0][0] != "0"
    steps_sql = STEPS_SQL.format(
        cache_read="coalesce(sum(s.cache_read_input_tokens), 0)" if has_cache else "0",
        cache_write="coalesce(sum(s.cache_creation_input_tokens), 0)" if has_cache else "0")
    rows = query(args.container, steps_sql)
    if query(args.container, HAS_CHAT)[0][0] == "t":
        rows += query(args.container, CHAT_SQL)

    out = []
    for date, agent, model, runs, failed, calls, tin, tout, cread, cwrite, cost, dur in rows:
        cls = MODEL_CLASS.get(model)
        if cls is None:
            sys.exit(f"No model class for {model}; add it to MODEL_CLASS")
        kwh = int(tout) * WH_PER_1K_OUT[cls] / 1000 * PUE / 1000
        out.append({"date": date, "agent": agent, "model": model, "model_class": cls, "region": args.region,
                    "runs": int(runs), "failed_runs": int(failed), "calls": int(calls),
                    "tokens_in": int(tin), "tokens_out": int(tout),
                    "cache_read_tokens": int(cread), "cache_write_tokens": int(cwrite),
                    "cost_usd": round(float(cost), 4),
                    "duration_s": round(int(dur) / 1000, 1),
                    "kwh": round(kwh, 6), "co2_kg": round(kwh * g / 1000, 7)})

    out.sort(key=lambda r: (r["date"], r["agent"]))
    dest = ROOT / "data/oceanv2.json"
    dest.write_text(json.dumps(out, ensure_ascii=False) + "\n", encoding="utf-8")
    calls = sum(r["calls"] for r in out)
    print(f"wrote {dest.relative_to(ROOT)}: {len(out)} rows, {calls} model calls, "
          f"${sum(r['cost_usd'] for r in out):.2f}, {sum(r['kwh'] for r in out) * 1000:.1f} Wh estimated")


if __name__ == "__main__":
    main()
