#!/usr/bin/env python3
"""Check that the static dashboard is complete: every data file parses, every script and
stylesheet the page loads exists, and the daily data has the fields the charts need.

Used by the GitLab pipeline (.gitlab-ci.yml); run it locally with  python3 scripts/check-site.py
Exits with 1 and a list of problems if anything is wrong.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
problems = []

html = (ROOT / "index.html").read_text(encoding="utf-8")

# Data files named in dash.load({...}) must exist and be valid JSON.
load = re.search(r"dash\.load\(\{(.*?)\}\)", html, re.S)
data = dict(re.findall(r"(\w+):'([^']+)'", load.group(1))) if load else {}
if not data:
    problems.append("index.html: no dash.load({...}) found")
parsed = {}
for name, path in data.items():
    f = ROOT / path
    try:
        parsed[name] = json.loads(f.read_text(encoding="utf-8"))
    except FileNotFoundError:
        problems.append(f"{path}: missing (dataset '{name}')")
    except json.JSONDecodeError as e:
        problems.append(f"{path}: invalid JSON ({e})")

# Scripts and stylesheets the page loads, directly or through the sequential loader.
refs = re.findall(r'<script src="([^"]+)"', html) + re.findall(r'<link[^>]+href="([^"]+\.css)"', html)
loader = re.search(r"const files=\[([^\]]+)\]", html)
if loader:
    refs += re.findall(r"'([^']+)'", loader.group(1))
for ref in refs:
    if not ref.startswith("http") and not (ROOT / ref).is_file():
        problems.append(f"index.html loads {ref}, which is missing")

# The charts expect these fields on every daily row.
need = {"date", "agent", "platform", "calls", "tokens_in", "tokens_out", "kwh", "co2_kg", "cost_eur"}
for i, row in enumerate(parsed.get("daily") or []):
    gap = need - row.keys()
    if gap:
        problems.append(f"data/daily.json row {i + 1}: missing {', '.join(sorted(gap))}")
        break

if problems:
    print("Site check failed:")
    for p in problems:
        print("  -", p)
    sys.exit(1)
days = len({r["date"] for r in parsed.get("daily", [])})
print(f"Site check passed: {len(data)} datasets, {len(refs)} files, {days} days of data.")
