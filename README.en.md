# dsh-workbuddy-dual-site

Connect both WorkBuddy CN (`copilot.tencent.com`) and WorkBuddy International (`www.workbuddy.ai`) to [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness), with multi-account switching per site.

The international site stays untouched (handled by the official `workbuddy-to-dsh` plugin). This project adds the CN side: two sites coexist with isolated credentials.

## Why a config generator, not an adapter bundle

Loading a new adapter bundle requires restarting DSH, which interrupts the running session. Instead this project:
- ships a CLI that **text-splices** a `workbuddy-cn` provider into your own `cordis.patch.yml`;
- relies on DSH HMR so changes take effect **immediately, no restart**;
- never touches credentials — you paste the token into your own `.credentials.yaml`.

## Layout

| Site | Bridge port | Provider |
|---|---|---|
| International | 8790 | `workbuddy` (official plugin) |
| CN | 8791 | `workbuddy-cn` (OpenAI-compatible, isolated bridge) |

## Quick start
1. Copy `workbuddy-to-dsh/bridge/` to an isolated dir; use `.env.example` (port 8791, separate credential dir, `WORKBUDDY_LOGIN_REGION=cn`, `WORKBUDDY_CREDENTIAL_SOURCE=plugin`, own token). Fix the `../lib/tps.mjs` import to `./lib/tps.mjs`.
2. Device login: `POST /v1/auth/device {"region":"cn"}`; open the URL; confirm with `GET /v1/auth/device?state=...` → `ready`.
3. `npx dsh-workbuddy-dual-site generate --patch <cordis.patch.yml> --credentials <.credentials.yaml> --port 8791` (auto backup, idempotent).
4. Fill `WBCN_LOCAL_TOKEN` in your `.credentials.yaml`. Refresh the DSH model picker (HMR, no restart).

## Multi-account switching
`GET /v1/auth/credentials` lists accounts; `POST /v1/auth/active {"uid":"..."}` switches. International GUI console: `http://127.0.0.1:8792/`.

**Important:** WorkBuddy identity = email. Different GitHub/Google accounts bound to the *same email* map to the same uid and overwrite each other. Use an account with a genuinely different email.

## Never
- Never `yaml.safe_dump` the patch (it reformats indentation and silently kills all models).
- Never kill/restart DSH just to verify (HMR handles it).
- Never commit tokens.

MIT license.
