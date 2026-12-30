"""Loopback-only Mr. Market viewer. Python 3.9+, standard library."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import threading
import time
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen
import webbrowser

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "public"
ORIGIN = "https://mmarket.fun"
MINT = json.loads((ROOT / "snapshot/state.json").read_bytes())["mint"]
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".png": "image/png", ".woff2": "font/woff2",
         ".json": "application/json; charset=utf-8", ".webp": "image/webp"}
FILES = {"/" + p.relative_to(ROOT if folder.name == "snapshot" else SITE).as_posix(): p
         for folder in (SITE, ROOT / "snapshot") for p in folder.rglob("*")
         if p.is_file() and p.suffix in TYPES}
FILES["/"] = SITE / "index.html"

# Keep the downloaded files untouched. Apply the adapter only to HTTP responses.
def build_module():
    source = (SITE / "js/app.js").read_text(encoding="utf-8")
    changes = [
        ("new URLSearchParams(location.search)", "marketParams"),
        ('fetch("/api/sells?', 'readMarket("/api/sells?'),
        ('fetch(\x60/api/chart?', 'readMarket(\x60/api/chart?'),
        ('fetch(hn)', 'readMarket(hn)'),
        ('!(Date.now()-i.now<6e4)', '!marketSnapshot&&!(Date.now()-i.now<6e4)'),
        ('Yt("test").textContent=i.live?', 'Yt("test").textContent=marketSnapshot?marketLabel(i.now):i.live?'),
        ('toggle("live",i.live)', 'toggle("live",i.live&&!marketSnapshot)'),
        ('ln=Pl(Yt("room"))', 'ln=marketRoom(Pl,Yt("room"))')
    ]
    for old, new in changes:
        if source.count(old) != (2 if old == "fetch(hn)" else 1):
            raise ValueError("Unexpected frontend version: " + old)
        source = source.replace(old, new)
    adapter = (ROOT / "local.js").read_text(encoding="utf-8-sig")
    return (adapter + "\n" + source).encode()

APP = build_module()
TTL = {"/api/state": 2, "/api/sells": 1.5, "/api/chart": 5}
LOCKS = {path: threading.Lock() for path in TTL}
CACHE = {}

def public_data(path, query):
    if path not in TTL:
        raise ValueError
    mint = query.get("mint", [MINT])[0]
    if not re.fullmatch("[1-9A-HJ-NP-Za-km-z]{32,44}", mint):
        raise ValueError
    suffix = {"/api/state": "", "/api/chart": "?step=1m&mint=" + mint,
              "/api/sells": "?mint=" + mint}[path]
    url = ORIGIN + path + suffix
    with LOCKS[path]:
        until, key, data = CACHE.get(path, (0, "", None))
        if time.monotonic() < until and key == url:
            return data
        with urlopen(url, timeout=4) as response:
            data = response.read(4_000_001)
        if len(data) > 4_000_000:
            raise OSError("Unexpected response size")
        obj = json.loads(data)
        field = {"/api/state": "feed", "/api/chart": "candles", "/api/sells": "trades"}[path]
        if not isinstance(obj, dict) or not isinstance(obj.get(field), list):
            raise OSError("Unexpected upstream response")
        if path == "/api/state" and obj.get("mint") != MINT:
            raise OSError("Site token has changed")
        CACHE[path] = time.monotonic() + TTL[path], url, data
        return data

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_bytes(self, data, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(data)
            except ConnectionError:
                pass  # Browser navigated away during a poll.

    def do_GET(self):
        port = self.server.server_port
        if self.headers.get("Host") not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return self.send_error(403)
        target = urlsplit(self.path)
        path = target.path
        if path == "/_viewer":
            return self.send_bytes(b"mmarket-local-v1", "text/plain")
        if path in FILES:
            file = FILES[path]
            data = APP if path == "/js/app.js" else file.read_bytes()
            return self.send_bytes(data, TYPES[file.suffix])
        if path not in TTL:
            return self.send_error(404)
        try:
            data = public_data(path, parse_qs(target.query, max_num_fields=8))
        except ValueError:
            return self.send_error(400)
        except Exception:
            return self.send_bytes(b'{"error":"Public feed unavailable"}', TYPES[".json"], 503)
        self.send_bytes(data, TYPES[".json"])

    do_HEAD = do_GET

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--port", type=int, default=8768)
    args = parser.parse_args()
    url = f"http://127.0.0.1:{args.port}/"
    page = url + ("?offline=1" if args.offline else "")
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    except OSError:
        with urlopen(url + "_viewer", timeout=2) as check:
            if check.read(64) != b"mmarket-local-v1":
                raise RuntimeError("Port occupied. Use --port 8769.")
        if args.open:
            webbrowser.open(page)
    else:
        stop = ROOT / f".stop-{args.port}"
        stop.unlink(missing_ok=True)
        server.timeout = 0.5
        print("Mr. Market  " + page + "\nCtrl+C to stop.", flush=True)
        if args.open:
            webbrowser.open(page)
        try:
            while not stop.exists():
                server.handle_request()
            stop.unlink(missing_ok=True)
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()
