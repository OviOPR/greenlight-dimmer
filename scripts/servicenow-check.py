#!/usr/bin/env python3
"""Check the connection to a ServiceNow instance and find the tables that hold AI usage.

Read-only. Reads only counts and table names: no ticket content, no user data.
Credentials come from the macOS Keychain, never from this file or the command line.

One-time setup (you type the password; it is not shown or saved anywhere else):
  security add-generic-password -s greenlight-servicenow -a <user id> -w

Usage:
  python3 scripts/servicenow-check.py --instance ven07815 --user <user id>
"""
import argparse, base64, json, ssl, subprocess, sys, urllib.error, urllib.parse, urllib.request


def tls_context():
    """Verify certificates with the macOS trust store (truststore) or certifi when installed:
    python.org builds of Python ship without CA certificates. Verification stays on."""
    try:
        import truststore
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        pass
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


TLS = tls_context()

SERVICE = "greenlight-servicenow"
# Name fragments of tables that may hold Now Assist / generative AI / AI agent usage.
# The exact names change between releases, so the script searches for them.
AI_HINTS = ["gen_ai", "genai", "now_assist", "sn_aia", "one_extend", "sys_cs_llm", "ai_agent", "llm"]


def password(user):
    r = subprocess.run(["security", "find-generic-password", "-s", SERVICE, "-a", user, "-w"],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"No Keychain entry for {user!r}. Run:\n  security add-generic-password -s {SERVICE} -a {user} -w")
    return r.stdout.rstrip("\n")


def get(base, auth, path, params):
    url = f"{base}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"Accept": "application/json", "Authorization": auth})
    try:
        with urllib.request.urlopen(req, timeout=30, context=TLS) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--instance", required=True, help="instance name, e.g. ven07815")
    ap.add_argument("--user", required=True, help="integration user id")
    a = ap.parse_args()
    base = f"https://{a.instance}.service-now.com"
    auth = "Basic " + base64.b64encode(f"{a.user}:{password(a.user)}".encode()).decode()

    # 1. Can we sign in and read? Counts only.
    for table in ("incident", "kb_knowledge"):
        code, body = get(base, auth, f"/api/now/stats/{table}", {"sysparm_count": "true"})
        if code == 401:
            sys.exit("Sign-in refused (401): check the user id and password, and that the account may use web services.")
        n = body["result"]["stats"]["count"] if code == 200 else f"HTTP {code} (no read access?)"
        print(f"{table:14} {n}")

    # 2. Which AI usage tables exist on this release?
    q = "^OR".join(f"nameLIKE{h}" for h in AI_HINTS)
    code, body = get(base, auth, "/api/now/table/sys_db_object",
                     {"sysparm_query": q, "sysparm_fields": "name,label", "sysparm_limit": "200"})
    if code != 200:
        print(f"\nCannot list tables (HTTP {code}). The account needs read access to sys_db_object.")
        return
    rows = sorted(body["result"], key=lambda r: r["name"])
    print(f"\nTables that may hold AI usage ({len(rows)}):")
    for r in rows:
        c, s = get(base, auth, f"/api/now/stats/{r['name']}", {"sysparm_count": "true"})
        n = s["result"]["stats"]["count"] if c == 200 else f"HTTP {c}"
        print(f"  {r['name']:45} {n:>10}  {r['label']}")


if __name__ == "__main__":
    main()
