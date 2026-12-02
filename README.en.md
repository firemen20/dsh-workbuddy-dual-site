# dsh-workbuddy-dual-site

[![CI](https://github.com/firemen20/dsh-workbuddy-dual-site/actions/workflows/ci.yml/badge.svg)](https://github.com/firemen20/dsh-workbuddy-dual-site/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Connect both **WorkBuddy CN** (`copilot.tencent.com`) and **WorkBuddy International** (`www.workbuddy.ai`) to [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) (DSH), with multi-account switching per site.

> The international site is handled by the official `workbuddy-to-dsh` plugin and is **left untouched** by this project. This project only adds the CN side: two sites coexist with isolated credentials and independent model groups.

[中文文档](README.md)

---

## Table of Contents

- [Features](#features)
- [Scope & Limitations](#scope--limitations)
- [Platform & Requirements](#platform--requirements)
- [How It Works](#how-it-works)
- [Installation](#installation)
- [Usage](#usage)
- [Multi-account Switching](#multi-account-switching)
- [Commands & API Reference](#commands--api-reference)
- [FAQ & Troubleshooting](#faq--troubleshooting)
- [Security & Privacy](#security--privacy)
- [Project Structure](#project-structure)
- [Contributing & License](#contributing--license)

---

## Features

1. **Dual-site coexistence**: the international site (native `workbuddy` provider) and the CN site (OpenAI-compatible `workbuddy-cn` provider) both appear in the DSH model picker without overwriting each other.
2. **Credential isolation**: the CN site uses its own bridge port, data directory, token, and login region (`cn`), fully isolated from the international account.
3. **Multi-account switching**: each site supports multiple WorkBuddy accounts, switched manually via API or the official console GUI.
4. **Hot reload, no restart**: the `workbuddy-cn` provider is written via text-level splice; DSH HMR applies it **immediately, without restarting** or interrupting the active session.
5. **Safe writes**: automatic backup before writing (`.bak-<timestamp>`), idempotent (re-running never duplicates), `--force` to rewrite.
6. **Zero credentials in repo**: no account, token, email, or internal IP in any code/doc/template; tokens are filled by the user in local config only.

## Scope & Limitations

**Use it when:**
- DSH is installed and you want to use WorkBuddy CN and International models together.
- You want WorkBuddy models exposed through a local OpenAI-compatible bridge to DSH or other OpenAI clients.
- You need to manage multiple WorkBuddy accounts in one DSH instance.

**Not for / limitations:**
- **Does not provide WorkBuddy accounts**: you must have valid CN/International accounts and comply with their terms of service.
- **Does not replace the official plugin**: the international site depends on the official `workbuddy-to-dsh` plugin; this project does not reimplement its adapter.
- **Does not modify DSH official entries**: it only inserts a provider block into your own patch; no official tables, no `settings.yaml`.
- **Account identity is the email**: different third-party logins (GitHub/Google) bound to the same email map to one WorkBuddy account (see [Multi-account Switching](#multi-account-switching)).
- **Not a generic proxy**: this project only generates config and wraps the approach; actual model requests go through the local bridge.

## Platform & Requirements

| Item | Requirement |
|---|---|
| OS | Cross-platform (Windows / macOS / Linux, wherever Node.js and DSH run); tested on Windows 11 |
| Node.js | `>= 18` (only Node built-in modules; no runtime `npm install` needed) |
| DSH | Installed and running; know the location of `~/.dsh/profiles/<profile>/cordis.patch.yml` and `.credentials.yaml` |
| International site | Official plugin `workbuddy-to-dsh` installed and enabled (provides `<INTL_PORT>` bridge and `workbuddy` provider) |
| CN bridge | Bridge scripts copied from `workbuddy-to-dsh/bridge/` into an isolated directory (see [Usage](#usage)) |
| Network | Host can reach `copilot.tencent.com` (CN) and `www.workbuddy.ai` (International); bridges listen on loopback only |
| Account | A valid WorkBuddy CN account (for the CN site); international account managed by the official plugin |

> Ports are **example defaults**: the international port is decided by the official plugin; the CN port is defined by you in `.env`. Replace all port numbers below with the ports your bridges actually listen on.

## How It Works

Loading a new adapter bundle requires restarting DSH, which interrupts the session. This project uses a "config generator" approach instead:

```
WorkBuddy CN  ──device login──> isolated bridge(:<CN_PORT>) ──OpenAI-compatible /v1──> workbuddy-cn provider ──> DSH model picker
WorkBuddy INT ──official plugin──> official bridge(:<INTL_PORT>) ──native adapter──> workbuddy provider ──> DSH model picker
```

- The `generate` CLI **text-splices** a `workbuddy-cn` provider into your own `cordis.patch.yml` (preserving indentation/comments/flow style, never whole-file YAML serialization).
- DSH HMR watches the patch and applies changes **immediately, no restart**.
- Tokens are written only into your local `.credentials.yaml`; this project never touches credential values.

## Installation

### Option 1: Install as a DSH bundle

In DSH plugin manager, add:

```
github:firemen20/dsh-workbuddy-dual-site
```

> This bundle follows the DSH plugin installation spec: `package.json.dsh.bundle.patch` points to `cordis.patch.yml`, whose `insert` row uses the package name and `config: {}`; it ships `locale/en.json`, `locale/zh.json`, and an `icon.svg`. Per spec it omits `meta.detail`, so the detail page falls back to this README.
>
> It is a "config generator + docs" plugin: loading it only logs one line — no adapter, no change to official entries, no restart. The actual provider is written to your patch by the `generate` command below.

### Option 2: Install through the DSH plugin market (Discover)

This repo ships a format-1 plugin market index, `plugin-market.json`. If you have enabled the official experimental plugin market bundle (`@deepseek-ai/dsh-experimental-plugin-market-bundle`):

1. In DSH **Settings → Plugin Market → Indexes**, add this index URL:
   ```
   https://raw.githubusercontent.com/firemen20/dsh-workbuddy-dual-site/main/plugin-market.json
   ```
2. Open the **Discover** tab and search `WorkBuddy dual-site`; the title, description, and icon will appear.
3. Install it — DSH installs the commit pinned in the index (`git+https://…#<commit>`).

> Index content is a third-party claim; installation still goes through `plugin_manager` and keeps its approval. An agent can also browse this index read-only with the `plugin_market` tool.

### Option 3: Use as a CLI (no dependencies)

```bash
npx dsh-workbuddy-dual-site --help
```

Or from source:

```bash
git clone https://github.com/firemen20/dsh-workbuddy-dual-site.git
cd dsh-workbuddy-dual-site
node bin/cli.mjs --help
```

## Usage

### Step 1: Set up the isolated CN bridge

1. Copy the official `workbuddy-to-dsh/bridge/` directory into an isolated directory (e.g. `workbuddy-cn-bridge/`).
2. Copy this project's `.env.example` to `.env` in that directory and edit:
   - `WORKBUDDY_PORT`: pick an unused port (example `<CN_PORT>`);
   - `WORKBUDDY_DATA_DIR` / `WORKBUDDY_CREDENTIAL_DIR` / `WORKBUDDY_STATE_FILE`: point inside this isolated directory (**never** at the international site's data dir);
   - `WORKBUDDY_LOGIN_REGION=cn`, `WORKBUDDY_CREDENTIAL_SOURCE=plugin`;
   - `WORKBUDDY_LOCAL_TOKEN`: replace with your own random token.
3. Fix the bridge script import: change `import '../lib/tps.mjs'` to `./lib/tps.mjs` in `workbuddy-bridge.mjs`, and place `tps.mjs` in the new directory's `lib/`.
4. Create `start.mjs`: load `.env` first, then `await import('./workbuddy-bridge.mjs')`.
5. Start the bridge (background): `node start.mjs`.

### Step 2: Device login for the CN account

```bash
curl -X POST http://127.0.0.1:<CN_PORT>/v1/auth/device \
  -H "Authorization: Bearer <your local token>" \
  -H "Content-Type: application/json" \
  -d '{"region":"cn","open":false}'
```

- Open the returned `url` in a browser and complete authorization;
- Poll `GET http://127.0.0.1:<CN_PORT>/v1/auth/device?state=<state>`; `status:"ready"` means success.

### Step 3: Generate the provider patch

```bash
npx dsh-workbuddy-dual-site generate \
  --patch  <your DSH config dir>/profiles/<profile>/cordis.patch.yml \
  --credentials <your DSH config dir>/.credentials.yaml \
  --port <CN_PORT> --token-env WBCN_LOCAL_TOKEN
```

Behavior:
- Automatically backs up `<patch>.bak-<timestamp>` first;
- Idempotent: skips if `workbuddy-cn` already exists (`--force` removes the old block and re-inserts);
- Only adds a `WBCN_LOCAL_TOKEN: ""` placeholder to `.credentials.yaml` under `refs:` — **you fill in the token from Step 1 yourself**.

Refresh the DSH model picker: a "**WorkBuddy CN (国内站)**" group should appear (HMR, no restart).

### Step 4: Verify

```bash
# Bridge health
npx dsh-workbuddy-dual-site verify-cn --url http://127.0.0.1:<CN_PORT>

# Real call (optional)
curl http://127.0.0.1:<CN_PORT>/v1/chat/completions \
  -H "Authorization: Bearer <your local token>" -H "Content-Type: application/json" \
  -d '{"model":"<a CN model>","messages":[{"role":"user","content":"hi"}],"stream":false}'
```

## Multi-account Switching

Switching is **manual** (the plugin only auto-switches on HTTP 429 rate limits).

```bash
# List accounts
curl http://127.0.0.1:<PORT>/v1/auth/credentials -H "Authorization: Bearer <local token>"

# Switch to a uid
curl -X POST http://127.0.0.1:<PORT>/v1/auth/active \
  -H "Authorization: Bearer <local token>" -H "Content-Type: application/json" \
  -d '{"uid":"<target uid>"}'
```

- The international site also has a console GUI (port configured by `workbuddy-to-dsh`, official default 8792).
- `<PORT>` is the bridge port of the corresponding site.

### ⚠️ Common trap: login always returns the same account

WorkBuddy identity = **email**. Different GitHub/Google logins bound to the **same email** are recognized by WorkBuddy as the same uid and overwrite each other. Check `/v1/auth/credentials`: if the uid never changes, it is the same email identity — clearing cookies or changing browser profiles will not help; use an account with a **genuinely different email**.

### Why does DSH show only one account?

DSH's `/workbuddy/status` has two fields: `bridgeAccount` (the current plugin account, switchable) and `desktopAccount` (the account in the desktop login file, fixed). The sidebar often shows the desktop account, so "missing one" is normal; the authoritative list is `/v1/auth/credentials`.

## Commands & API Reference

**CLI:**
| Command | Description |
|---|---|
| `generate --patch <path> [--credentials <path>] [--port <n>] [--token-env <name>] [--models id:name,...] [--force]` | Generate/insert the `workbuddy-cn` provider with backup and idempotency |
| `verify-cn --url <url>` | Probe the CN bridge (GET `/v1/models`) |
| `--help` / `-h` | Show help |

**Bridge HTTP API (both sites):**
| Method | Path | Description |
|---|---|---|
| POST | `/v1/auth/device` | Start device login, body `{"region":"cn"|"global"}` |
| GET | `/v1/auth/device?state=<state>` | Poll login state (`pending` / `ready`) |
| GET | `/v1/auth/credentials` | List accounts and activeUid |
| POST | `/v1/auth/active` | Switch account, body `{"uid":"..."}` |
| GET | `/v1/models` | List available models |
| POST | `/v1/chat/completions` | Chat completions (OpenAI-compatible) |

## FAQ & Troubleshooting

| Symptom | Cause & fix |
|---|---|
| All models disappeared, only the default remains | The patch was whole-file YAML-serialized, breaking indentation/comments. Restore byte-for-byte from `.bak-<timestamp>`; this project's generator only does text splice |
| Patch changes not applied | HMR has a short delay; refresh the model picker. Do not treat "process started before file modification" as a reason to restart |
| Login keeps returning the same account | Different third-party logins with the same email = same uid. Use an account with a different email |
| `verify-cn` cannot connect | Bridge not running or wrong port; check `node start.mjs` and `WORKBUDDY_PORT` in `.env` |
| `401 Bad credentials` (GitHub) | Publishing token expired/invalid; generate a new one |

## Security & Privacy

- No account, token, email, nickname, internal IP, or personal path exists in any file of this project; only public service domains and the repo's own URL.
- `generate` only writes an empty env-var name placeholder into your local `.credentials.yaml`; the token value is filled by you and never passes through this project's code.
- Do not paste tokens, `.cred` files, or desktop login file contents into issues/PRs. Report vulnerabilities privately via GitHub Security Advisories.

## Project Structure

```
dsh-workbuddy-dual-site/
├── bin/cli.mjs              # CLI entry (generate / verify-cn)
├── lib/generate.mjs         # Safe text-level patch generator (core)
├── lib/index.js             # DSH bundle entry (Host apply)
├── locale/en.json, zh.json  # Localized plugin title/description
├── icon.svg                 # Plugin icon (original)
├── docs/                    # Deep docs (architecture decision / patch discipline)
├── tests/check-patch.mjs    # Generator structure & idempotency tests
├── cordis.patch.yml         # DSH bundle patch
├── .env.example             # CN isolated bridge config template
├── README.md / README.en.md # Chinese / English docs
└── .github/                 # issue/PR templates, SECURITY, CI
```

## Contributing & License

Issues and PRs are welcome. Run `npm run lint` and `npm test` before submitting. Any patch-related change must keep the text-level splice and must not introduce whole-file YAML serialization.

Released under the [MIT](LICENSE) license.
