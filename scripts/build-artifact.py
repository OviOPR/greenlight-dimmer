#!/usr/bin/env python3
"""Build dist/artifact.html: a single-page version of the dashboard for publishing as a Claude artifact.

The artifact viewer wraps the page in its own <html>/<head>/<body>, only loads scripts from approved CDNs,
and serves files published beside the page. So this script:
- keeps only the body content, with the title and styles inlined at the top,
- loads d3 from cdnjs instead of vendor/,
- inlines dash-runtime.js and dashboard.js,
- leaves data/*.json as separate files the page fetches by relative URL.
The local app (index.html + src/) is unchanged; run this after editing it, then republish.
"""
import pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
read = lambda p: (root / p).read_text(encoding="utf-8")
html = read("index.html")

title = re.search(r"<title>(.*?)</title>", html, re.S).group(1)
body = re.search(r"<body>(.*)</body>", html, re.S).group(1)

# Drop the local script tags at the end of the body; they are rebuilt below.
body = body[: body.index('<script src="vendor/d3.min.js"></script>')].rstrip()
# The viewer blocks downloads, so the artifact keeps only the Copy CSV button.
body = re.sub(r'<button type="button" class="em-btn" id="esrs-csv">.*?</button>', "", body, flags=re.S)
load_map = re.search(r"dash\.load\((\{.*?\})\)", html, re.S).group(1)

for js in ("src/dash-runtime.js", "src/dashboard.js", "src/assets.js", "src/simulator.js", "src/importer.js", "src/tabs.js", "src/assistant.js"):
    assert "</script" not in read(js), js + " contains </script"

page = f"""<title>{title}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
{read("src/theme.css")}
{read("src/dashboard.css")}
</style>
{body}
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>
<script>
{read("src/dash-runtime.js")}
</script>
<script>
// Load the datasets, then run the dashboard code.
function runDashboard(){{
{read("src/dashboard.js")}
{read("src/assets.js")}
{read("src/simulator.js")}
{read("src/importer.js")}
{read("src/tabs.js")}
{read("src/assistant.js")}
}}
dash.load({load_map}).then(()=>{{dash.rollToToday('daily');runDashboard();}});
</script>
"""
out = root / "dist" / "artifact.html"
out.parent.mkdir(exist_ok=True)
out.write_text(page, encoding="utf-8")
print("wrote", out.relative_to(root), len(page), "bytes")
