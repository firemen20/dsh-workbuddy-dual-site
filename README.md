# dsh-workbuddy-dual-site

把 **WorkBuddy 国内站**（`copilot.tencent.com`）与 **国际站**（`www.workbuddy.ai`）同时接入 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness)（DSH），并支持每站多账号切换。

> 国际站由官方插件 `workbuddy-to-dsh` 负责，**本项目完全不动它**；本项目只补齐国内站，做到两站并存、凭据隔离。

## 为什么做成"配置生成器"而不是直接注册 adapter

加载一个新的 adapter bundle 需要重启 DSH，会中断当前会话。本项目改为：
- 提供 CLI，把 `workbuddy-cn` provider **文本级 splice** 进你自己的 `cordis.patch.yml`；
- DSH 的 HMR 热重载让改动**立即生效，无需重启**；
- 不接触任何账号凭据，token 只由你填进自己的 `.credentials.yaml`。

## 架构

| 站点 | 桥端口（示例默认） | 提供方 | DSH provider |
|---|---|---|---|
| 国际站 | `<INTL_PORT>`（官方默认 8790） | 官方 `workbuddy-to-dsh` 插件 | `workbuddy`（原生 adapter） |
| 国内站 | `<CN_PORT>`（示例 8791） | 独立桥实例（本项目的 `.env.example`） | `workbuddy-cn`（OpenAI 兼容） |

> 端口均为**示例默认值**：国际站端口由官方插件决定，国内站端口由你在 `.env` 里自定。下文命令里的端口号请替换成你自己桥实际监听的端口。

两站桥使用**不同的数据目录 / token / login region**，凭据按 uid 存储且目录隔离，互不覆盖。

## 快速开始

### 1. 搭国内站独立桥
把 `workbuddy-to-dsh` 的 `bridge/` 复制到独立目录，按 `.env.example` 写 `.env`（自定端口如 `<CN_PORT>`、独立凭据目录、`WORKBUDDY_LOGIN_REGION=cn`、`WORKBUDDY_CREDENTIAL_SOURCE=plugin`、独立 token）。
注意：复制过来的 `workbuddy-bridge.mjs` 里 `import '../lib/tps.mjs'` 要改成 `./lib/tps.mjs`，并把 `tps.mjs` 放到新目录的 `lib/` 下。

启动桥：`node start.mjs`（`start.mjs` 先读 `.env` 再 `import('./workbuddy-bridge.mjs')`）。

### 2. 设备码登录国内站账号
```bash
curl -X POST http://127.0.0.1:<CN_PORT>/v1/auth/device \
  -H "Authorization: Bearer <你的本地token>" \
  -H "Content-Type: application/json" \
  -d '{"region":"cn","open":false}'
```
浏览器打开返回的 `url` 完成授权；用 `GET /v1/auth/device?state=<state>` 查到 `status:"ready"` 即成功。

### 3. 生成 provider patch
```bash
npx dsh-workbuddy-dual-site generate \
  --patch  C:/Users/<你>/.dsh/profiles/desktop/cordis.patch.yml \
  --credentials C:/Users/<你>/.dsh/.credentials.yaml \
  --port <CN_PORT> --token-env WBCN_LOCAL_TOKEN
```
- 自动先备份 `.bak-<时间戳>`；
- 幂等：已存在 `workbuddy-cn` 会跳过（加 `--force` 强制重写）；
- 只向 `.credentials.yaml` 的 `refs:` 补一个 `WBCN_LOCAL_TOKEN: ""` 占位，**你需要自己填入第 1 步的 token**。

刷新 DSH 模型选择器，应出现「**WorkBuddy CN (国内站)**」分组（HMR 即时生效，不要重启）。

### 4. 验证
```bash
npx dsh-workbuddy-dual-site verify-cn --url http://127.0.0.1:<CN_PORT>
```

## 多账号切换（手动）

```bash
# 列出账号
curl http://127.0.0.1:<INTL_PORT>/v1/auth/credentials -H "Authorization: Bearer <国际站token>"
# 切换
curl -X POST http://127.0.0.1:<INTL_PORT>/v1/auth/active \
  -H "Authorization: Bearer <国际站token>" -H "Content-Type: application/json" \
  -d '{"uid":"<目标uid>"}'
```
国际站另有控制台 GUI（端口由 `workbuddy-to-dsh` 配置，官方默认 8792）。

### ⚠️ 关键坑：反复登录仍是同一个账号
WorkBuddy 的账号身份 = **邮箱**。用不同的 GitHub/Google 账号但绑定**同一个邮箱**，WorkBuddy 服务端仍识别为同一 uid，凭据会互相覆盖。判断方法：看 `/v1/auth/credentials` 的 uid 是否变化；不变就是同一邮箱身份，清 cookie / 换浏览器 profile 都没用，必须换**绑定不同邮箱**的账号。

### DSH 界面只看到一个账号？
DSH `/workbuddy/status` 有 `bridgeAccount`（plugin 当前账号，可切）和 `desktopAccount`（桌面登录文件里的账号，固定）两个字段。侧边栏常显示 desktop 账号，看起来"少一个"是正常的，账号列表以 `/v1/auth/credentials` 为准。

## ❌ 千万别做

- **不要用 `yaml.safe_dump` 整体重写 `cordis.patch.yml`**：DSH patch 混用 flow/block style、注释、`!!js` 标签，整体序列化会改缩进导致**所有模型消失、只剩默认一个**。本项目的生成器只做文本级 splice。
- **不要为验证而 kill/restart DSH**：当前会话可能就跑在 DSH 里；HMR 会让 patch 改动立即生效。
- **不要把 token 提交进仓库**：本项目任何文件都不含凭据。

## 许可证
MIT
