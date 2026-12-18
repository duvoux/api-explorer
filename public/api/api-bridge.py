#!/usr/bin/env python3
"""Local bridge between https://duvoux.net/api (an HTTP / API client in the browser) and the network of your machine.

    python3 api-bridge.py [--port 8796] [--origin URL] [--no-default-origin] [--store PATH | --no-store]
                          [--max-body MB] [--quiet]

A browser page cannot send every request: CORS hides the answers of most APIs, some headers are forbidden
(Host, Cookie, Origin, Content-Length…), Set-Cookie is never readable, TLS errors are opaque, and an HTTPS page
cannot reach a plain-HTTP host. This bridge sends the requests the /api page builds, from your machine, with
Python's standard library only (nothing to install), and hands the whole answer back to the page:
  - listens on 127.0.0.1, answers only Host 127.0.0.1/localhost (no DNS rebinding);
  - answers only the allowed origin (https://duvoux.net) with CORS; --origin adds another page (e.g. your own
    build on http://localhost:4321), --no-default-origin then drops duvoux.net;
  - every call needs the random token printed at start (Authorization: Bearer);
  - it sends what the page asks, to the host the page names, with your machine's network (VPN, internal hosts,
    localhost services included): that is its purpose, so only give its token to the page;
  - it keeps no history, no cookie jar and no credentials: the page holds your collections in your browser;
    with a store file (default ~/.config/api-explorer/workspace.json, mode 600, --no-store to disable), the page
    can also save them there and load them back, nowhere else;
  - each request is printed here as one line (method, URL without its query string, status, time), never its
    headers nor its body; --quiet prints nothing.
WebSocket: POST /ws/open relays one connection (custom headers allowed), its messages streamed to the page.
Nothing goes through duvoux.net: the page talks to this bridge from your browser.
Stop it with Ctrl+C. Python 3.8+, standard library only.
"""

import argparse
import base64
import hmac
import http.client
import json
import os
import queue
import re
import secrets
import signal
import socket
import ssl
import struct
import sys
import threading
import time
import uuid
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urljoin, urlsplit

VERSION = "1"
PAGE = "https://duvoux.net/api"
METHOD = re.compile(r"^[A-Za-z][A-Za-z0-9!#$%&'*+.^_`|~-]{0,31}$")
HNAME = re.compile(r"^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,256}$")
REDIRECTS = (301, 302, 303, 307, 308)


def now():
    return time.strftime("%H:%M:%S")


class SendError(Exception):
    def __init__(self, phase, msg):
        super().__init__(msg)
        self.phase = phase


def clean_headers(raw):
    out = []
    for kv in raw or []:
        if not isinstance(kv, (list, tuple)) or len(kv) != 2:
            raise SendError("request", "headers: a list of [name, value]")
        k, v = str(kv[0]).strip(), str(kv[1])
        if not HNAME.match(k) or "\r" in v or "\n" in v:
            raise SendError("request", f"invalid header: {k[:60]!r}")
        out.append((k, v))
    return out


def has(headers, name):
    n = name.lower()
    return any(k.lower() == n for k, _ in headers)


def decode_body(data, enc):
    enc = (enc or "").strip().lower()
    if enc in ("gzip", "x-gzip"):
        return zlib.decompress(data, 16 + zlib.MAX_WBITS)
    if enc == "deflate":
        try:
            return zlib.decompress(data)
        except zlib.error:
            return zlib.decompress(data, -zlib.MAX_WBITS)
    return None


def cert_info(sock):
    """the peer certificate (only when it was verified: ssl gives nothing otherwise)"""
    try:
        c = sock.getpeercert()
    except (ValueError, OSError):
        return None
    if not c:
        return None
    flat = lambda rdn: ", ".join(f"{k}={v}" for part in rdn for k, v in part)  # noqa: E731
    return {"subject": flat(c.get("subject", ())), "issuer": flat(c.get("issuer", ())),
            "notBefore": c.get("notBefore", ""), "notAfter": c.get("notAfter", ""),
            "san": [v for k, v in c.get("subjectAltName", ()) if k == "DNS"][:50]}


def connect(u, timeout, verify, alpn=("http/1.1",)):
    """(socket, timings, peer, tls) for the URL's host: DNS, TCP and TLS measured one by one"""
    host = u.hostname
    if not host:
        raise SendError("request", "URL without a host")
    https = u.scheme in ("https", "wss")
    port = u.port or (443 if https else 80)
    t0 = time.perf_counter()
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as e:
        raise SendError("dns", f"{host}: {e.strerror or e}") from None
    t_dns = time.perf_counter()
    sock, err = None, None
    for fam, typ, proto, _, addr in infos:
        s = socket.socket(fam, typ, proto)
        s.settimeout(timeout)
        try:
            s.connect(addr)
            sock = s
            break
        except OSError as e:
            err = e
            s.close()
    if sock is None:
        raise SendError("connect", f"{host}:{port}: {getattr(err, 'strerror', None) or err}")
    t_conn = time.perf_counter()
    peer = sock.getpeername()[0]
    tls = None
    if https:
        ctx = ssl.create_default_context()
        if not verify:
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
        if alpn:
            ctx.set_alpn_protocols(list(alpn))
        try:
            sock = ctx.wrap_socket(sock, server_hostname=host)
        except ssl.SSLCertVerificationError as e:
            sock.close()
            raise SendError("tls", f"certificate refused: {e.verify_message or e} (untick 'verify TLS' to send anyway)") from None
        except (ssl.SSLError, OSError) as e:
            sock.close()
            raise SendError("tls", f"TLS: {e}") from None
        tls = {"version": sock.version(), "cipher": (sock.cipher() or ("",))[0], "verified": verify, "cert": cert_info(sock)}
    t_tls = time.perf_counter()
    ms = lambda a, b: round((b - a) * 1000, 2)  # noqa: E731
    return sock, {"dns": ms(t0, t_dns), "connect": ms(t_dns, t_conn), "tls": ms(t_conn, t_tls) if https else 0}, peer, tls, t0, port


def one(method, url, headers, body, timeout, verify, max_body, decode):
    u = urlsplit(url)
    if u.scheme not in ("http", "https"):
        raise SendError("request", "only http:// and https:// URLs")
    sock, timing, peer, tls, t0, port = connect(u, timeout, verify)
    host = u.hostname
    default_port = port == (443 if u.scheme == "https" else 80)
    hosthdr = (f"[{host}]" if ":" in host else host) + ("" if default_port else f":{port}")
    conn = http.client.HTTPConnection(host, port, timeout=timeout)
    conn.sock = sock
    path = (u.path or "/") + (f"?{u.query}" if u.query else "")
    sent = []
    try:
        conn.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
        defaults = [("Host", hosthdr), ("User-Agent", f"api-bridge/{VERSION}"), ("Accept", "*/*")]
        if decode:
            defaults.append(("Accept-Encoding", "gzip, deflate"))
        for k, v in defaults:
            if not has(headers, k):
                sent.append((k, v))
        sent += headers
        if body and not has(headers, "Content-Length") and not has(headers, "Transfer-Encoding"):
            sent.append(("Content-Length", str(len(body))))
        elif not body and method in ("POST", "PUT", "PATCH") and not has(headers, "Content-Length"):
            sent.append(("Content-Length", "0"))
        for k, v in sent:
            conn.putheader(k, v)
        conn.endheaders(body or None)
        t_sent = time.perf_counter()
        resp = conn.getresponse()
        t_first = time.perf_counter()
        chunks, size, truncated = [], 0, False
        while True:
            c = resp.read(65536)
            if not c:
                break
            size += len(c)
            if size > max_body:
                chunks.append(c[: len(c) - (size - max_body)])
                truncated = True
                break
            chunks.append(c)
        t_end = time.perf_counter()
    except (socket.timeout, TimeoutError):
        conn.close()
        raise SendError("timeout", f"no answer within {timeout:g} s") from None
    except (http.client.HTTPException, OSError, ValueError) as e:
        conn.close()
        raise SendError("http", f"{type(e).__name__}: {e}") from None
    conn.close()
    raw = b"".join(chunks)
    rheaders = resp.getheaders()
    enc = resp.getheader("Content-Encoding", "")
    data, decoded = raw, False
    if decode and enc and not truncated:
        try:
            d = decode_body(raw, enc)
            if d is not None:
                data, decoded = d, True
        except zlib.error:
            pass
    ms = lambda a, b: round((b - a) * 1000, 2)  # noqa: E731
    timing.update({"send": ms(t0, t_sent) - timing["dns"] - timing["connect"] - timing["tls"],
                   "wait": ms(t_sent, t_first), "download": ms(t_first, t_end), "total": ms(t0, t_end)})
    timing["send"] = round(max(timing["send"], 0), 2)
    return {"status": resp.status, "reason": resp.reason, "httpVersion": "HTTP/1.0" if resp.version == 10 else "HTTP/1.1",
            "headers": [[k, v] for k, v in rheaders], "body": base64.b64encode(data).decode(), "size": len(data),
            "wireSize": len(raw), "decoded": decoded, "truncated": truncated, "timing": timing, "peer": peer, "tls": tls,
            "url": url, "sent": [[k, v] for k, v in sent]}


def send(req, max_body):
    method = str(req.get("method", "GET")).upper()
    if not METHOD.match(method):
        raise SendError("request", "invalid method")
    url = str(req.get("url", "")).strip()
    headers = clean_headers(req.get("headers"))
    try:
        body = base64.b64decode(req.get("body") or "", validate=True)
    except ValueError:
        raise SendError("request", "body: base64 expected") from None
    timeout = min(max(float(req.get("timeout") or 30), 1), 600)
    follow, verify = bool(req.get("follow", True)), bool(req.get("verify", True))
    decode = bool(req.get("decode", True))
    hops = []
    for _ in range(11):
        res = one(method, url, headers, body, timeout, verify, max_body, decode)
        loc = next((v for k, v in res["headers"] if k.lower() == "location"), "")
        if not (follow and res["status"] in REDIRECTS and loc):
            res["redirects"] = hops
            res["method"] = method
            return res
        hops.append({"status": res["status"], "url": url, "location": loc, "ms": res["timing"]["total"],
                     "cookies": [v for k, v in res["headers"] if k.lower() == "set-cookie"]})
        nxt = urljoin(url, loc)
        if urlsplit(nxt).hostname != urlsplit(url).hostname:  # like curl: credentials stay with their host
            headers = [(k, v) for k, v in headers if k.lower() not in ("authorization", "cookie", "proxy-authorization")]
        if res["status"] == 303 or (res["status"] in (301, 302) and method not in ("GET", "HEAD")):
            method, body = ("HEAD" if method == "HEAD" else "GET"), b""
            headers = [(k, v) for k, v in headers if k.lower() not in ("content-type", "content-length")]
        url = nxt
    raise SendError("redirect", "more than 10 redirects")


# ── WebSocket relay ──

class WsConn:
    """One WebSocket opened by the bridge for the page; messages queued for GET /ws/out"""
    all = {}
    lock = threading.Lock()

    def __init__(self, url, headers, protocols, timeout, verify):
        u = urlsplit(url)
        if u.scheme not in ("ws", "wss"):
            raise SendError("request", "only ws:// and wss:// URLs")
        sock, timing, peer, tls, t0, port = connect(u, timeout, verify, alpn=None)
        host = u.hostname
        hosthdr = (f"[{host}]" if ":" in host else host) + ("" if port == (443 if u.scheme == "wss" else 80) else f":{port}")
        key = base64.b64encode(os.urandom(16)).decode()
        path = (u.path or "/") + ("?" + u.query if u.query else "")
        lines = [f"GET {path} HTTP/1.1", f"Host: {hosthdr}", "Upgrade: websocket", "Connection: Upgrade",
                 f"Sec-WebSocket-Key: {key}", "Sec-WebSocket-Version: 13"]
        if protocols:
            lines.append("Sec-WebSocket-Protocol: " + ", ".join(protocols))
        lines += [f"{k}: {v}" for k, v in headers if k.lower() not in ("host", "upgrade", "connection") and not k.lower().startswith("sec-websocket-")]
        sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode("latin-1", "replace"))
        self.f = sock.makefile("rb")
        status = self.f.readline().decode("latin-1").strip()
        hs = []
        while True:
            line = self.f.readline()
            if line in (b"\r\n", b"\n", b""):
                break
            k, _, v = line.decode("latin-1").partition(":")
            hs.append([k.strip(), v.strip()])
        if " 101 " not in status + " ":
            sock.close()
            raise SendError("http", f"handshake refused: {status}")
        sock.settimeout(None)
        self.sock, self.wlock, self.q, self.closed = sock, threading.Lock(), queue.Queue(), False
        self.id, self.url, self.last = uuid.uuid4().hex, url, time.time()
        self.info = {"id": self.id, "status": status, "headers": hs, "peer": peer, "tls": tls,
                     "ms": round((time.perf_counter() - t0) * 1000, 2)}
        with WsConn.lock:
            WsConn.all[self.id] = self
        threading.Thread(target=self.reader, daemon=True).start()

    def send(self, data, opcode):
        n = len(data)
        hdr = bytearray([0x80 | opcode])
        if n < 126:
            hdr.append(0x80 | n)
        elif n < 65536:
            hdr += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            hdr += bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        body = (int.from_bytes(data, "big") ^ int.from_bytes((mask * (n // 4 + 1))[:n], "big")).to_bytes(n, "big") if n else b""
        with self.wlock:
            self.sock.sendall(bytes(hdr) + mask + body)

    def _read(self, n):
        d = self.f.read(n)
        if len(d) < n:
            raise EOFError
        return d

    def reader(self):
        buf, op0 = b"", None
        try:
            while True:
                h = self._read(2)
                op, n = h[0] & 0x0F, h[1] & 0x7F
                if n == 126:
                    n = struct.unpack(">H", self._read(2))[0]
                elif n == 127:
                    n = struct.unpack(">Q", self._read(8))[0]
                mask = self._read(4) if h[1] & 0x80 else None
                data = self._read(n)
                if mask:
                    data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
                if op == 9:
                    self.send(data, 10)
                    continue
                if op == 10:
                    continue
                if op == 8:
                    code = struct.unpack(">H", data[:2])[0] if len(data) >= 2 else 1005
                    self.q.put({"t": "close", "code": code, "reason": data[2:].decode(errors="replace"), "at": time.time()})
                    break
                if op:
                    op0 = op
                buf += data
                if h[0] & 0x80:
                    if op0 == 1:
                        self.q.put({"t": "text", "data": buf.decode(errors="replace"), "at": time.time()})
                    else:
                        self.q.put({"t": "binary", "data": base64.b64encode(buf).decode(), "at": time.time()})
                    buf, op0 = b"", None
        except (EOFError, OSError, ValueError):
            if not self.closed:
                self.q.put({"t": "close", "code": 1006, "reason": "connection lost", "at": time.time()})
        self.close(send_close=False)

    def close(self, send_close=True):
        if self.closed:
            return
        self.closed = True
        if send_close:
            try:
                self.send(struct.pack(">H", 1000), 8)
            except OSError:
                pass
            self.q.put({"t": "close", "code": 1000, "reason": "closed by the page", "at": time.time()})
        try:
            self.sock.close()
        except OSError:
            pass
        threading.Timer(60, lambda: WsConn.all.pop(self.id, None)).start()

    @classmethod
    def get(cls, key):
        with cls.lock:
            return cls.all.get(key)


# ── Workspace file (collections, environments), only when the page saves there ──

def store_read(path):
    if not path or not os.path.isfile(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def store_write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def make_handler(cfg):
    class Handler(BaseHTTPRequestHandler):
        server_version = "api-bridge/" + VERSION
        protocol_version = "HTTP/1.0"

        def log_message(self, fmt, *a):
            pass

        def say(self, line):
            if not cfg["quiet"]:
                print(f"{now()} {line}")

        def origin_ok(self):
            return self.headers.get("Origin") in cfg["origins"]

        def host_ok(self):
            return self.headers.get("Host", "") in cfg["hosts"]

        def token_ok(self):
            auth = self.headers.get("Authorization", "")
            return hmac.compare_digest(auth.encode(), ("Bearer " + cfg["token"]).encode())

        def cors(self):
            if self.origin_ok():
                self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
                self.send_header("Vary", "Origin")

        def reply(self, code, obj):
            body = json.dumps(obj).encode()
            self.send_response(code)
            self.cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def fail(self, code, msg, phase=""):
            self.reply(code, {"status": "Failure", "code": code, "phase": phase, "message": msg})

        def guard(self):
            if not self.host_ok():
                self.fail(403, "host not allowed")
            elif not self.origin_ok():
                self.fail(403, "origin not allowed (start the bridge with --origin for another page)")
            elif not self.token_ok():
                self.fail(401, "bad or missing bridge token")
            else:
                return True
            return False

        def body_json(self, limit):
            n = int(self.headers.get("Content-Length") or 0)
            if n > limit:
                raise SendError("request", f"request over {limit // 2**20} MB")
            try:
                return json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                raise SendError("request", "JSON body expected") from None

        def do_OPTIONS(self):
            if not (self.host_ok() and self.origin_ok()):
                return self.fail(403, "origin not allowed")
            self.send_response(204)
            self.cors()
            self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Accept, Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "600")
            self.end_headers()

        def do_GET(self):
            if not self.guard():
                return
            u = urlsplit(self.path)
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            if u.path == "/bridge":
                return self.reply(200, cfg["info"])
            if u.path == "/workspace":
                if not cfg["store"]:
                    return self.fail(404, "no store file (bridge started with --no-store)")
                try:
                    return self.reply(200, {"path": cfg["store"], "data": store_read(cfg["store"])})
                except (OSError, ValueError) as e:
                    return self.fail(500, f"store file: {e}")
            if u.path == "/ws/out":
                return self.ws_out(q.get("id", ""))
            self.fail(404, "unknown path: /bridge, /workspace, /ws/out or POST /send, /workspace, /ws/open, /ws/send, /ws/close")

        def ws_out(self, key):
            ws = WsConn.get(key)
            if not ws:
                return self.fail(404, "no such WebSocket")
            self.send_response(200)
            self.cors()
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.close_connection = True
            try:
                while True:
                    try:
                        m = ws.q.get(timeout=15)
                    except queue.Empty:
                        m = {"t": "ping"}  # keeps the stream open, tells a closed page apart
                    self.wfile.write((json.dumps(m) + "\n").encode())
                    self.wfile.flush()
                    if m.get("t") == "close":
                        return
            except OSError:  # the page went away: so does the connection
                ws.close()

        def do_POST(self):
            if not self.guard():
                return
            path = urlsplit(self.path).path
            try:
                if path == "/send":
                    req = self.body_json(cfg["max_body"] * 2 + 2**20)
                    try:
                        res = send(req, cfg["max_body"])
                    except SendError as e:
                        self.say(f"{str(req.get('method', 'GET')).upper():7} {str(req.get('url', ''))[:120].split('?')[0]} ✗ {e.phase}: {str(e)[:120]}")
                        return self.fail(502, str(e), e.phase)
                    self.say(f"{res['method']:7} {res['url'][:120].split('?')[0]} → {res['status']} ({res['timing']['total']:.0f} ms, {res['size']} B)")
                    return self.reply(200, res)
                if path == "/workspace":
                    if not cfg["store"]:
                        return self.fail(404, "no store file (bridge started with --no-store)")
                    data = self.body_json(32 * 2**20)
                    store_write(cfg["store"], data)
                    self.say(f"workspace saved to {cfg['store']}")
                    return self.reply(200, {"path": cfg["store"], "saved": True})
                if path == "/ws/open":
                    req = self.body_json(2**20)
                    url = str(req.get("url", ""))
                    try:
                        ws = WsConn(url, clean_headers(req.get("headers")), [str(p) for p in req.get("protocols") or []][:10],
                                    min(max(float(req.get("timeout") or 20), 1), 120), bool(req.get("verify", True)))
                    except SendError as e:
                        self.say(f"WS      {url[:120].split('?')[0]} ✗ {e.phase}: {str(e)[:120]}")
                        return self.fail(502, str(e), e.phase)
                    self.say(f"WS      {url[:120].split('?')[0]} → open")
                    return self.reply(200, ws.info)
                if path in ("/ws/send", "/ws/close"):
                    req = self.body_json(cfg["max_body"] + 2**20)
                    ws = WsConn.get(str(req.get("id", "")))
                    if not ws or ws.closed:
                        return self.fail(404, "no such WebSocket (closed?)")
                    if path == "/ws/close":
                        ws.close()
                        return self.reply(200, {"closed": True})
                    if req.get("binary"):
                        ws.send(base64.b64decode(req.get("data") or ""), 2)
                    else:
                        ws.send(str(req.get("data", "")).encode(), 1)
                    return self.reply(200, {"sent": True})
            except SendError as e:
                return self.fail(400, str(e), e.phase)
            except OSError as e:
                return self.fail(500, str(e))
            self.fail(404, "unknown path")

    return Handler


def parse_args():
    p = argparse.ArgumentParser(description="Local bridge for https://duvoux.net/api (HTTP / API client)")
    p.add_argument("--port", type=int, default=8796, help="local port (default 8796)")
    p.add_argument("--origin", action="append", default=[], help="extra allowed page origin, e.g. http://localhost:4321 for `make dev`")
    p.add_argument("--no-default-origin", action="store_true", help="do not allow https://duvoux.net: only the --origin pages")
    p.add_argument("--store", default="", help="workspace file the page may save to (default ~/.config/api-explorer/workspace.json)")
    p.add_argument("--no-store", action="store_true", help="no workspace file: the page keeps everything in the browser")
    p.add_argument("--max-body", type=int, default=50, help="largest answer handed to the page, in MB (default 50)")
    p.add_argument("--quiet", action="store_true", help="print nothing per request")
    p.add_argument("--exit-on-stdin-eof", action="store_true", help=argparse.SUPPRESS)
    return p.parse_args()


def main():
    sys.stdout.reconfigure(line_buffering=True, errors="replace")
    sys.stderr.reconfigure(errors="replace")
    args = parse_args()
    if args.exit_on_stdin_eof:  # an app holds our stdin: when it quits or crashes, so do we
        def watch():
            try:
                while sys.stdin.buffer.read(4096):
                    pass
            except (OSError, ValueError):
                pass
            os._exit(0)
        threading.Thread(target=watch, daemon=True).start()
    store = "" if args.no_store else os.path.expanduser(args.store or os.path.join(
        os.environ.get("XDG_CONFIG_HOME") or os.path.join("~", ".config"), "api-explorer", "workspace.json"))
    token = secrets.token_urlsafe(24)
    default_origins = set() if args.no_default_origin else {"https://duvoux.net", "https://www.duvoux.net"}
    origins = {*default_origins, *[o.rstrip("/") for o in args.origin]}
    if not origins:
        sys.exit("--no-default-origin: give the page that may use the bridge with --origin (e.g. http://localhost:4321)")
    cfg = {"token": token, "origins": origins, "quiet": args.quiet, "store": store, "max_body": args.max_body * 2**20,
           "hosts": {f"127.0.0.1:{args.port}", f"localhost:{args.port}"},
           "info": {"version": VERSION, "store": store, "maxBody": args.max_body * 2**20, "ws": True,
                    "python": sys.version.split()[0]}}
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(cfg))
    except OSError as e:
        sys.exit(f"port {args.port}: {e} (choose another one with --port)")
    server.daemon_threads = True
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    print(f"api-bridge {VERSION} — requests sent from this machine for the /api page")
    print(f"Workspace file: {store}" if store else "Workspace file: none (--no-store)")
    links = ([PAGE] if default_origins else []) + [f"{o}/api" for o in sorted(origins - default_origins)]
    for i, page in enumerate(links):
        print(f"{'Open:' if i == 0 else '  or:'} {page}#bridge=127.0.0.1:{args.port}&token={token}")
    print("Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
