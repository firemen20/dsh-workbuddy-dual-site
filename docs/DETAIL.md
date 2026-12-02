# WorkBuddy dual-site bridge

Adds the WorkBuddy CN site alongside the international site in DeepSeek Harness, with isolated credentials and per-site multi-account switching.

## What it does

- Writes a `workbuddy-cn` OpenAI-compatible provider into your own DSH patch through a **text-level splice** (never whole-file YAML serialization).
- DSH HMR applies the change immediately — no restart, no interrupted session.
- Keeps CN and International credentials in separate bridges, tokens, and data directories.
- Backs up the patch before writing and skips duplicates (idempotent).
- Ships a CLI (`generate`, `verify-cn`) and an isolated-bridge `.env` template.

## How to use

1. Set up an isolated CN bridge from `workbuddy-to-dsh/bridge/` using `.env.example` (own port, own token, `WORKBUDDY_LOGIN_REGION=cn`).
2. Device-login your CN account on that bridge.
3. Run `generate --patch <path> --credentials <path> --port <CN_PORT>` and fill the local token in `.credentials.yaml`.
4. Refresh the DSH model picker — a "WorkBuddy CN (国内站)" group appears.

See the README for full commands, the bridge API, and multi-account switching.

## Limitations

- You must already have valid WorkBuddy CN / International accounts; this bundle does not provide accounts.
- The international site is handled by the official `workbuddy-to-dsh` plugin and is left untouched.
- WorkBuddy identity is the email: accounts bound to the same email map to one uid.
- The bridge runs as a local background process; restart it after a machine reboot.
