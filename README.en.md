# dsh-workbuddy-dual-site

Connect both WorkBuddy CN (`copilot.tencent.com`) and WorkBuddy International (`www.workbuddy.ai`) to [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness), with multi-account switching per site.

The international site stays untouched (handled by the official `workbuddy-to-dsh` plugin). This project adds the CN side: two sites coexist with isolated credentials.

## Why a config generator, not an adapter bundle

Loading a new adapter bundle requires restarting DSH, which interrupts the running session. Instead this project:
- ships a CLI that **text-splices** a `workbuddy-cn` provider into your own `cordis.patch.yml`;
- relies on DSH HMR so changes take effect **immediately, no restart**;
- never touches credentials — you paste the token into your own `.credentials.yaml`.

## Layout

| Site | Bridge port (example default) | Provider |
|---|---|---|
| International | `<INTL_PORT>` (official default 8790) | `workbuddy` (official plugin) |
| CN | `<CN_PORT>` (example 8791) | `workbuddy-cn` (OpenAI-compatible, isolated bridge) |

> Ports above are **example defaults**. Replace them with the ports your own bridges actually listen on.

## Quick start
1. Copy `workbuddy-to-dsh/bridge/` to an isolated dir; use `.env.example` (pick your own `<CN_PORT>`, separate credential dir, `WORKBUDDY_LOGIN_REGION=cn`, `WORKBUDDY_CREDENTIAL_SOURCE=plugin`, own token). Fix the `../lib/tps.mjs` import to `./lib/tps.mjs`.
2. Device login: `POST /v1/auth/device {"region":"cn"}`; open the URL; confirm with `GET /v1/auth/device?state=...` → `ready`.
3. `npx dsh-workbuddy-dual-site generate --patch <cordis.patch.yml> --credentials <.credentials.yaml> --port <CN_PORT>` (auto backup, idempotent).
4. Fill your token env name in `.credentials.yaml`. Refresh the DSH model picker (HMR, no restart).

## Multi-account switching
`GET /v1/auth/credentials` lists accounts; `POST /v1/auth/active {"uid":"..."}` switches. The international GUI console port is configured by `workbuddy-to-dsh` (official default 8792).

**Important:** WorkBuddy identity = email. Different GitHub/Google accounts bound to the *same email* map to the same uid and overwrite each other. Use an account with a genuinely different email.

## Never
- Never `yaml.safe_dump` the patch (it reformats indentation and silently kills all models).
- Never kill/restart DSH just to verify (HMR handles it).
- Never commit tokens.

MIT license.
