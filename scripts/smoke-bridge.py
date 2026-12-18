#!/usr/bin/env python3
"""Start test of the bridge, run by the release workflow on every target before publishing.

    python3 scripts/smoke-bridge.py dist/api-bridge            # a built binary
    python3 scripts/smoke-bridge.py public/api/api-bridge.py   # or the script itself (run with this Python)

It starts the bridge for real, reads the link it prints, then checks over HTTP that it answers with the token,
refuses without it, refuses another page's origin and another Host, and that it really sends a request: to a
small HTTP server this script starts on 127.0.0.1 (no outside network), with a header a browser would refuse,
a body, a redirect and a Set-Cookie to read back. The workspace file goes to a temporary folder, never the
machine's own ~/.config.
"""
import base64
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(errors="replace")  # the bridge prints — and →, a Windows code page may lack them
BIN = os.path.abspath(sys.argv[1])
ORIGIN = "https://duvoux.net"
procs = []


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


PORT = free_port()


class Target(BaseHTTPRequestHandler):
    """The API the bridge is asked to call: echoes what it received, redirects /old to /echo."""

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path == "/old":
            self.send_response(302)
            self.send_header("Location", "/echo?from=old")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.answer(b"")

    def do_POST(self):
        self.answer(self.rfile.read(int(self.headers.get("Content-Length") or 0)))

    def answer(self, body):
        out = json.dumps({"method": self.command, "path": self.path, "cookie": self.headers.get("Cookie"),
                          "body": body.decode("utf-8", "replace")}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Set-Cookie", "session=smoke; HttpOnly")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)


def request(path, token=None, origin=ORIGIN, body=None, host=None):
    headers = {"Host": host or f"127.0.0.1:{PORT}", "Origin": origin, "Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", data=data, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


def check(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'} {name}" + (f": {detail[:300]}" if detail and not ok else ""), flush=True)
    if not ok:
        raise SystemExit(1)


def start_bridge(args):
    cmd = [sys.executable, BIN] if BIN.endswith(".py") else [BIN]
    p = subprocess.Popen([*cmd, "--port", str(PORT), *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding="utf-8", errors="replace")
    procs.append(p)
    out, token = [], None
    found = threading.Event()

    def read():
        nonlocal token
        for line in p.stdout:
            out.append(line.rstrip())
            print("  | " + line.rstrip(), flush=True)
            m = re.search(r"#bridge=127\.0\.0\.1:\d+&token=([\w-]+)", line)
            if m and not token:
                token = m[1]
                found.set()
        found.set()

    threading.Thread(target=read, daemon=True).start()
    found.wait(120)
    check("bridge printed its link with a token", bool(token), "\n".join(out))
    return token


def main():
    target = ThreadingHTTPServer(("127.0.0.1", 0), Target)
    threading.Thread(target=target.serve_forever, daemon=True).start()
    api = f"http://127.0.0.1:{target.server_address[1]}"
    store = os.path.join(tempfile.mkdtemp(), "workspace.json")
    token = start_bridge(["--store", store])

    code, body = request("/bridge", token)
    check("GET /bridge answers with the token", code == 200 and '"version"' in body, f"{code} {body}")

    code, body = request("/send", token, body={
        "method": "POST", "url": api + "/echo", "headers": [["Cookie", "a=1"], ["Content-Type", "text/plain"]],
        "body": base64.b64encode(b"hello bridge").decode()})
    res = json.loads(body) if code == 200 else {}
    echo = json.loads(base64.b64decode(res.get("body", "")) or b"{}")
    check("POST /send reaches the API, with a body and a header a browser would refuse (Cookie)",
          res.get("status") == 200 and echo.get("body") == "hello bridge" and echo.get("cookie") == "a=1",
          f"{code} {body}")
    check("the answer's Set-Cookie is handed back to the page",
          any(k.lower() == "set-cookie" and "session=smoke" in v for k, v in res.get("headers", [])), body)

    code, body = request("/send", token, body={"method": "GET", "url": api + "/old"})
    res = json.loads(body) if code == 200 else {}
    check("a redirect is followed and reported", res.get("status") == 200 and len(res.get("redirects", [])) == 1,
          f"{code} {body}")

    code, body = request("/send", token, body={"method": "GET", "url": "file:///etc/passwd"})
    check("a URL other than http(s) is refused", code in (400, 502) and "http" in body, f"{code} {body}")

    code, body = request("/workspace", token, body={"collections": [{"name": "smoke"}]})
    check("POST /workspace saves to the store file", code == 200 and os.path.isfile(store), f"{code} {body}")
    code, body = request("/workspace", token)
    check("GET /workspace reads it back", code == 200 and '"smoke"' in body, f"{code} {body}")

    code, body = request("/bridge")
    check("refused without the token", code == 401, f"{code} {body}")
    code, body = request("/bridge", token, origin="https://evil.example")
    check("refused from another origin", code == 403, f"{code} {body}")
    code, body = request("/bridge", token, host="evil.example")
    check("refused with another Host (DNS rebinding)", code == 403, f"{code} {body}")
    target.shutdown()
    print("smoke test passed", flush=True)


try:
    main()
finally:
    for p in procs:
        p.terminate()
    for p in procs:
        try:
            p.wait(10)
        except subprocess.TimeoutExpired:
            p.kill()
