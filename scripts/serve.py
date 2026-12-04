#!/usr/bin/env python3
"""Local server for the dashboard: static files, plus the Sync button's endpoint.

  python3 scripts/serve.py            (npm start runs this)  ->  http://localhost:8080

GET  /api/sync   status: is a sync running, when the ServiceNow data was last written, last result
POST /api/sync   runs scripts/import-servicenow.py once (read-only on ServiceNow) and rewrites
                 data/servicenow-live.json and data/import/servicenow-live.csv

Listens on 127.0.0.1 only. POST needs the header X-GreenLight-Sync: 1, which a page on another
site cannot send without a CORS preflight this server never allows, so only this dashboard can
start a sync. Instance and user come from SN_INSTANCE / SN_USER (defaults ven07815 /
greenlight.reader); the password stays in the macOS Keychain (see scripts/servicenow-check.py).
Nothing is committed, pushed or published: that stays a deliberate step.
"""
import http.server, json, os, subprocess, sys, threading, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("PORT", "8080"))
INSTANCE = os.environ.get("SN_INSTANCE", "ven07815")
USER = os.environ.get("SN_USER", "greenlight.reader")
LIVE = ROOT / "data/servicenow-live.json"

state = {"running": False, "ok": None, "message": "", "finished_at": None}
lock = threading.Lock()


def run_sync():
    cmd = [sys.executable, str(ROOT / "scripts/import-servicenow.py"), "--instance", INSTANCE, "--user", USER,
           "--csv", "data/import/servicenow-live.csv"]
    try:
        p = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=600)
        lines = [l for l in p.stdout.splitlines() if l.startswith("wrote data/servicenow-live.json")]
        err = (p.stderr.strip().splitlines() or [""])[-1]
        ok, msg = p.returncode == 0, (lines[0] if lines else err or f"exit {p.returncode}")
    except subprocess.TimeoutExpired:
        ok, msg = False, "ServiceNow did not answer within 10 minutes"
    with lock:
        state.update(running=False, ok=ok, message=msg, finished_at=time.strftime("%Y-%m-%dT%H:%M:%S"))


def status():
    with lock:
        s = dict(state)
    s.update(available=True, instance=INSTANCE,
             synced_at=time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(LIVE.stat().st_mtime)) if LIVE.exists() else None)
    return s


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def end_headers(self):
        if self.path.startswith("/api/") or self.path.split("?")[0].endswith((".json", ".js", ".css", ".html", "/")):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/sync":
            return self._json(200, status())
        return super().do_GET()

    def do_POST(self):
        if self.path.split("?")[0] != "/api/sync":
            return self._json(404, {"error": "not found"})
        if self.headers.get("X-GreenLight-Sync") != "1":
            return self._json(403, {"error": "missing header"})
        with lock:
            if state["running"]:
                return self._json(409, {"error": "a sync is already running"})
            state.update(running=True, ok=None, message="Reading ServiceNow…")
        threading.Thread(target=run_sync, daemon=True).start()
        return self._json(202, status())

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 128  # the page fetches ~10 files at once; the default backlog of 5 drops some
        daemon_threads = True
    srv = Server(("127.0.0.1", PORT), Handler)
    print(f"GreenLight Dimmer on http://localhost:{PORT}  (Sync: ServiceNow {INSTANCE} as {USER})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
