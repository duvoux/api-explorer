# api-explorer

An HTTP / API client in your browser, in the spirit of Postman, that can send its requests from your own
machine through a small local bridge. This is the code behind [duvoux.net/api](https://duvoux.net/api). It
is published so you can read it, build it and run it yourself.

## What it does

- **Requests** of every method, with URL parameters, headers and bodies: JSON, text, XML, form, multipart
  with files, GraphQL.
- **Authentication**: Bearer, Basic, API key, and AWS Signature V4 computed in your browser (WebCrypto).
- **`{{variables}}` and environments**, collections and folders, history.
- **The answer**: status, timings (DNS, TCP, TLS, wait, download), size, headers, cookies, the TLS
  certificate, and a formatted body (coloured JSON with a filter, XML, HTML in a sandboxed preview, images,
  hex), plus the equivalent curl command.
- **Import and export**: Postman v2.1 collections and environments, OpenAPI 3 and Swagger 2 (JSON or YAML),
  curl both ways (paste a curl command into the URL field).
- **WebSocket**, relayed by the bridge with your own headers.

Without the bridge, the page sends straight from your browser with `fetch`, within the browser's rules (CORS,
forbidden headers, no Set-Cookie, no plain-HTTP host from an HTTPS page). With the bridge, requests go out from
your machine with none of those limits: any host, internal or plain HTTP included, every header, every cookie.

## Desktop app

**API Explorer** is the same client in its own window, with the bridge inside: no Python, no terminal, no
link to copy. Download it from the [latest release](https://github.com/duvoux/api-explorer/releases/latest):

| System | File |
|---|---|
| macOS (Apple Silicon / Intel) | `api-explorer-macos-arm64.dmg` / `api-explorer-macos-amd64.dmg` |
| Windows (x64 / ARM) | `api-explorer-windows-amd64-setup.exe` / `api-explorer-windows-arm64-setup.exe` |
| Linux (x64) | `api-explorer-linux-amd64.deb` or `api-explorer-linux-amd64.AppImage` |
| Linux (ARM) | `api-explorer-linux-arm64.deb` |

It starts the bridge on a free port of 127.0.0.1 and opens the client already connected. Options on the app's
command line go to the bridge:

```bash
open -a "API Explorer" --args --no-store              # macOS: no workspace file
"API Explorer.exe" --max-body 200                     # Windows: answers up to 200 MB
api-explorer --store ~/work/api-workspace.json        # Linux: another workspace file
```

The page gets no access to the app's native side (no Tauri permission): it talks to the bridge over HTTP like
in a browser, and the bridge accepts only the app's origin. The bridge stops when the app quits, even after
a crash.

The app is not signed. On macOS, after copying it to Applications: `xattr -cr "/Applications/API Explorer.app"`
(or right click → Open). On Windows, SmartScreen asks once: More info → Run anyway. The code is in
[src-tauri/](src-tauri/).

## Run it

The bridge needs Python 3.8+ and nothing else: it uses the standard library only.

```bash
python3 public/api/api-bridge.py                 # workspace file in ~/.config/api-explorer/workspace.json
python3 public/api/api-bridge.py --no-store      # the page keeps everything in the browser
python3 public/api/api-bridge.py --help
```

The bridge prints a link to https://duvoux.net/api with a one-time token. Open it and the page connects.

### Standalone executable, no Python to install

Each [release](https://github.com/duvoux/api-explorer/releases/latest) has the bridge as a single file (Python
inside) for Linux, macOS and Windows, on amd64 and arm64: `api-bridge-<system>-<arch>`. It takes the same
options as the script. Each one is built by [the release workflow](.github/workflows/release.yml) from this
repository and started for real on its system before release ([scripts/smoke-bridge.py](scripts/smoke-bridge.py)).

```bash
chmod +x api-bridge-macos-arm64 && ./api-bridge-macos-arm64 --help
sha256sum -c SHA256SUMS --ignore-missing                       # from the same release
gh attestation verify api-bridge-macos-arm64 --repo duvoux/api-explorer
```

The files are not signed. On macOS, run `xattr -d com.apple.quarantine <file>` first (or right click → Open).
On Windows, SmartScreen asks once: More info → Run anyway.

### Your own build of the page, without duvoux.net

```bash
npm install
npm run build && npm run preview                     # serves the page on http://localhost:4321
python3 public/api/api-bridge.py --no-default-origin --origin http://localhost:4321
```

`--no-default-origin` makes the bridge refuse https://duvoux.net, so only your build can use it. It prints
a link to `http://localhost:4321/api#bridge=…`. The paths are the same as on duvoux.net: `/api` in French,
`/en/api` in English, `/es/api` in Spanish, and `/en/api/securite` for the security model.

### Check that the bridge is the one served by duvoux.net

```bash
curl -s https://duvoux.net/api/api-bridge.py | shasum -a 256
shasum -a 256 public/api/api-bridge.py        # also in SHA256SUMS
```

The page at duvoux.net/api shows the same fingerprint, and so does [its security page](https://duvoux.net/en/api/securite).

### Smoke test

```bash
python3 scripts/smoke-bridge.py public/api/api-bridge.py      # or a built binary
```

It starts the bridge, sends a request through it to a small HTTP server on 127.0.0.1, and checks that the
token, the page's origin and the `Host` header are enforced. Nothing leaves the machine.

## Security

See [SECURITY.md](SECURITY.md) for the threat model: what the bridge does, what it refuses, what it keeps,
and what duvoux.net can and cannot see.

## Layout

| Path | What |
|---|---|
| `public/api/api-bridge.py` | The bridge: a single file, Python standard library only |
| `src/components/ApiExplorer.astro` | The page: requests, answers, collections, connection to the bridge |
| `src/components/ApiSecurity.astro` | The security page, with the bridge's SHA-256 computed at build time |
| `src/lib/apiModel.ts` | Workspace model: requests, collections, environments, variables |
| `src/lib/apiSend.ts`, `apiSigv4.ts` | Sending (direct or through the bridge), auth, AWS SigV4 signing |
| `src/lib/apiCurl.ts`, `apiImport.ts` | curl both ways; Postman, OpenAPI and Swagger import and export |
| `src/lib/apiView.ts` | Answer views: JSON, XML, HTML, hex |
| `src-tauri/` | The desktop app |

On duvoux.net the same files sit inside the site, which is a private repository. They are copied here
byte for byte, so `public/api/api-bridge.py` has the same SHA-256 as the one the site serves. The other
explorers of the same site are at [duvoux/k8s-explorer](https://github.com/duvoux/k8s-explorer) and
[duvoux/aws-explorer](https://github.com/duvoux/aws-explorer).

## Status

This is a personal project. It has no automated tests besides the bridge's smoke test. Issues and pull
requests are welcome.

## License

MIT. See [LICENSE](LICENSE).
