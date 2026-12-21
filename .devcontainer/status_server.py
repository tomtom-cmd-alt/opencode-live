#!/usr/bin/env python3
"""opencode-live status server.

Serves the repo root on 0.0.0.0:8081 with CORS headers, plus a live
/status.json that reports the installed tool versions. The GitHub Pages
site pings /ping.png for liveness and fetches /status.json for the info tab.
"""
import json
import os
import subprocess
import socketserver
from http.server import SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8081


def first_line(cmd: str) -> str:
    """Run a shell command and return its first line of output."""
    try:
        out = subprocess.run(
            cmd, shell=True, capture_output=True, text=True, timeout=15
        )
        if out.returncode != 0:
            return "not installed"
        text = (out.stdout or "").strip()
        return text.splitlines()[0] if text else "unavailable"
    except Exception:
        return "unavailable"


def build_status() -> bytes:
    status = {
        "ok": True,
        "codespace": os.environ.get("CODESPACE_NAME", "unknown"),
        "updated": __import__("datetime").datetime.utcnow()
        .replace(microsecond=0)
        .isoformat()
        + "Z",
        "opencode": first_line("opencode --version"),
        "ttyd": first_line("ttyd --version"),
        "filebrowser": first_line("filebrowser version"),
        "python": first_line("python3 --version"),
    }
    return (json.dumps(status, indent=2) + "\n").encode()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):  # quiet
        pass

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.split("?")[0] == "/status.json":
            body = build_status()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_HEAD(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", "0")
        self.end_headers()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with Server(("0.0.0.0", PORT), Handler) as httpd:
        httpd.serve_forever()
