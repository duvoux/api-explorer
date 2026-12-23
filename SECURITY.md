# Security model

The page runs in your browser. The bridge, which is optional, runs on your machine and sends the requests
the page asks for, **with your network**. This file describes what each part does, what it refuses, and what
you trust when you use it.

## Who talks to whom

```
browser (page from duvoux.net, or your own build)
   │  direct: fetch to the API, within the browser's CORS rules
   │  or HTTP to 127.0.0.1 only, Bearer token
   ▼
api-bridge.py (127.0.0.1:8796)
   │  Python standard library: http.client, ssl, socket
   ▼
the host you named in the request (public, internal, VPN, localhost…)
```

Nothing goes through duvoux.net. The site serves static files only (HTML, JS, CSS, the bridge script). It
never receives your requests, their answers, your collections or the bridge token.

## Without the bridge

- The page sends the request with `fetch`, from your browser, without the browser's cookies or credentials
  (`credentials: 'omit'`) and without a Referer.
- The browser applies its own rules: it shows the answer only when the server allows this page (CORS), drops
  forbidden headers (`Host`, `Cookie`, `Origin`, `Content-Length`…), hides `Set-Cookie`, and refuses plain-HTTP
  hosts from an HTTPS page (except localhost).

## The bridge's guards

| Guard | Detail |
|---|---|
| Loopback only | It listens on 127.0.0.1 (port 8796 by default) and answers only `Host: 127.0.0.1` or `localhost` with that port. That blocks DNS rebinding. |
| One page origin | CORS answers only https://duvoux.net, plus each `--origin` you add. `--no-default-origin` drops duvoux.net. Other origins get a 403. |
| Token | A random token (`secrets.token_urlsafe(24)`) is printed at start and checked on every request with a constant-time comparison. The link carries it in the URL fragment (`#bridge=…&token=…`), which browsers never send to a server. The page keeps it in `sessionStorage` for the tab, then removes it from the address bar. |
| URL schemes | `http://` and `https://` for requests, `ws://` and `wss://` for WebSocket. Nothing else (no `file://`). |
| Redirects | Followed only when the page asks, at most 10. `Authorization`, `Cookie` and `Proxy-Authorization` are dropped when the host changes, like curl. |
| TLS | Certificates are verified by default with the system's trust store. The page can untick "verify TLS" for one request; the bridge then accepts any certificate for that request only. |
| What it prints | One line per request: method, URL **without** its query string, status, time, size. Never the headers or the body. `--quiet` prints nothing. |
| What it keeps | Nothing: no history, no cookie jar, no credential. One exception: when you save to the bridge file in the page, your collections and environments go to `~/.config/api-explorer/workspace.json` (mode 600), read back on request. `--store PATH` picks another file, `--no-store` forbids it. |
| Sizes and time | Answers handed to the page up to 50 MB (`--max-body`), request bodies up to twice that, workspace up to 32 MB. Timeout between 1 and 600 s per request (120 s to open a WebSocket). |
| Dependencies | None: Python 3.8+ and its standard library. |

## What the bridge does not restrict

The bridge is an HTTP client: it sends whatever request the page builds to whatever host the page names, from
your machine. That includes hosts only your machine can reach: services on localhost, your local network,
hosts behind your VPN, and cloud metadata endpoints such as 169.254.169.254 if you run it on a cloud
instance. There is no allow-list of hosts. This is the point of the tool, and also why the token and the
page's origin are required: whoever holds both can use your network as you.

## What you trust

1. **The page you open.** A page whose origin the bridge accepts, with the token, can send requests from your
   machine. The /api pages are static files on S3 behind CloudFront: no server-side code generates them,
   and no database or interface can change them. Changing the page would take write access to the AWS
   account that hosts it, or a malicious npm dependency at build time. That is unlikely but not impossible.
   Stop the bridge (Ctrl+C) when you are not using it. To remove that risk entirely, build the page from
   this repository and run the bridge with `--no-default-origin --origin http://localhost:4321`.
2. **The token.** Give it to no other page. It is valid until the bridge stops; a new start prints a new one.
3. **The bridge script.** It is one readable file using the Python standard library only. Check that the
   one you run matches this repository:
   `curl -s https://duvoux.net/api/api-bridge.py | shasum -a 256` against `SHA256SUMS`.
4. **The desktop app.** It starts the same bridge, built with PyInstaller by the release workflow, and accepts
   only the app's own origin (`--no-default-origin`). The page gets no Tauri permission.

## Your data

- Collections, environments, variables and history stay in your browser (`localStorage` of the page's
  origin), or in the bridge's workspace file when you ask. Nothing is sent to duvoux.net or anywhere else.
- Variables marked secret and the secret auth fields (tokens, passwords, keys) are masked on screen, and
  emptied from exports unless you ask to include them.
- The AWS SigV4 signature is computed in your browser (WebCrypto): your AWS keys are sent nowhere, only the
  signature goes with the request.
- The HTML preview of an answer is shown in a sandboxed frame: no script, no form, no access to the page.

## Outbound calls

- The bridge calls only the hosts named in the requests you send. It makes no call of its own (no update
  check, no telemetry).
- On duvoux.net, the Content-Security-Policy of /api allows connections to any HTTPS or WSS host (it is an
  HTTP client) and to the loopback: `connect-src 'self' https: wss: http://127.0.0.1:* http://localhost:*
  ws://127.0.0.1:* ws://localhost:*`. Scripts come only from the site itself.

## What duvoux.net sees

- The standard CloudFront access logs: your IP address, user agent, and the paths you load (never the
  `#fragment`, which carries the token). They feed a private traffic statistics page.
- Neither your requests, nor their answers, nor your collections.
- There is no analytics script, no cookie and no tracker on /api.
- duvoux.net loads its fonts from Google Fonts. A build from this repository doesn't: they are part of it.

## Reporting a problem

Open an issue, or for anything sensitive write to contact@duvoux.net.
