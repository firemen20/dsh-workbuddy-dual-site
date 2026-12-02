# dsh-workbuddy-dual-site

[![CI](https://github.com/firemen20/dsh-workbuddy-dual-site/actions/workflows/ci.yml/badge.svg)](https://github.com/firemen20/dsh-workbuddy-dual-site/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

把 **WorkBuddy 国内站**（`copilot.tencent.com`）与 **国际站**（`www.workbuddy.ai`）同时接入 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness)（下称 DSH），并支持每个站点多账号切换。

> 国际站由官方插件 `workbuddy-to-dsh` 负责，**本项目不改动它**；本项目只补齐国内站，实现两站并存、凭据隔离、模型分组互不干扰。

[English README](README.en.md)

---

## 目录

- [功能特性](#功能特性)
- [使用范围与限制](#使用范围与限制)
- [平台与配置要求](#平台与配置要求)
- [工作原理](#工作原理)
- [安装](#安装)
- [使用方法](#使用方法)
- [多账号切换](#多账号切换)
- [命令与 API 参考](#命令与-api-参考)
- [常见问题与排错](#常见问题与排错)
- [安全与隐私](#安全与隐私)
- [项目结构](#项目结构)
- [贡献与许可证](#贡献与许可证)

---

## 功能特性

1. **双站并存**：国际站（原生 `workbuddy` provider）与国内站（OpenAI 兼容 `workbuddy-cn` provider）同时在 DSH 模型选择器中显示，互不覆盖。
2. **凭据隔离**：国内站使用独立的桥端口、独立数据目录、独立 token、独立登录区域（`cn`），与国际站账号彻底隔离。
3. **多账号切换**：每个站点支持多个 WorkBuddy 账号，通过 API 或官方控制台图形界面手动切换。
4. **热重载、不重启**：通过文本级 splice 写入 `workbuddy-cn` provider，DSH 的 HMR 即时生效，**无需重启 DSH**，不打断正在进行的会话。
5. **安全写入**：写入前自动备份（`.bak-<时间戳>`），幂等（重复运行不会重复插入），支持 `--force` 强制重写。
6. **零凭据入库**：本项目代码、文档、配置模板中不含任何账号、token、邮箱、内网地址；token 由使用者自行填入本地配置。

## 使用范围与限制

**适用：**
- 已安装 DSH，且希望同时使用 WorkBuddy 国内站与国际站模型。
- 希望把 WorkBuddy 的模型能力经本地 OpenAI 兼容桥接入 DSH 或其他 OpenAI 客户端。
- 需要在一个 DSH 实例内管理多个 WorkBuddy 账号。

**不适用 / 限制：**
- **不提供 WorkBuddy 账号本身**：需自备有效的 WorkBuddy 国内站/国际站账号，并遵守其服务条款。
- **不替代官方插件**：国际站依赖官方 `workbuddy-to-dsh` 插件；本项目不重复实现国际站 adapter。
- **不修改 DSH 官方条目**：仅向用户自己的 patch 插入 provider 块，不改官方表格、不写 `settings.yaml`。
- **账号身份以邮箱为准**：同一邮箱绑定的不同第三方登录（GitHub/Google 等）会被 WorkBuddy 识别为同一账号（详见[多账号切换](#多账号切换)）。
- **不作为通用代理**：本项目只做配置生成与方案封装，实际模型请求由本地桥转发。

## 平台与配置要求

| 项目 | 要求 |
|---|---|
| 操作系统 | 跨平台（Windows / macOS / Linux，只要能运行 Node.js 与 DSH）；本机实测环境为 Windows 11 |
| Node.js | `>= 18`（本项目仅用 Node 内置模块，无需 `npm install` 运行时依赖） |
| DSH | 已安装并能正常运行；了解其 `~/.dsh/profiles/<profile>/cordis.patch.yml` 与 `.credentials.yaml` 的位置 |
| 国际站 | 已安装并启用官方插件 `workbuddy-to-dsh`（提供 8790 桥与 `workbuddy` provider） |
| 国内站桥 | 需从 `workbuddy-to-dsh/bridge/` 复制桥脚本到独立目录（见[使用方法](#使用方法)） |
| 网络 | 本机可访问 `copilot.tencent.com`（国内站）与 `www.workbuddy.ai`（国际站）；桥仅监听本机回环地址 |
| 账号 | 有效的 WorkBuddy 国内站账号（用于国内站）；国际站账号由官方插件管理 |

> 端口均为**示例默认值**：国际站端口由官方插件决定，国内站端口由你在 `.env` 中自定义。下文所有端口号请替换成你自己桥实际监听的端口。

## 工作原理

加载新的 adapter bundle 需要重启 DSH，会中断当前会话。本项目改用「配置生成器」模式：

```
WorkBuddy 国内站 ──设备码登录──> 独立桥(:<CN_PORT>) ──OpenAI 兼容 /v1──> workbuddy-cn provider ──> DSH 模型选择器
WorkBuddy 国际站 ──官方插件──> 官方桥(:<INTL_PORT>) ──原生 adapter──> workbuddy provider ──> DSH 模型选择器
```

- CLI 的 `generate` 子命令把 `workbuddy-cn` provider **文本级 splice** 进你自己的 `cordis.patch.yml`（保留原缩进/注释/flow 风格，绝不整体 YAML 序列化）。
- DSH 的 HMR 监听 patch 文件变化，改动**立即生效，无需重启**。
- token 只写入你本地的 `.credentials.yaml`，本项目不接触、不保存凭据内容。

## 安装

### 方式一：作为 DSH bundle 安装

在 DSH 的插件管理中添加：

```
github:firemen20/dsh-workbuddy-dual-site
```

> 本 bundle 完全符合 DSH 插件安装规范：`package.json.dsh.bundle.patch` 指向 `cordis.patch.yml`，patch 内以 `insert` 插入本包条目（`name` 与包名一致、`config: {}`），并提供 `locale/en.json`、`locale/zh.json` 元数据与 `icon.svg` 图标。详情页按规范省略 `meta.detail`，回退到本 README。
>
> 它是"配置生成器 + 文档型"插件：加载后只写一条日志，不注册模型 adapter、不改官方条目、不重启 DSH。真正的 provider 由下面的 `generate` 命令写入你的 patch。

### 方式二：通过 DSH 插件市场（Discover）安装

本仓库自带一个符合 format 1 的插件市场索引 `plugin-market.json`。若你已启用官方实验性插件市场 bundle（`@deepseek-ai/dsh-experimental-plugin-market-bundle`）：

1. 在 DSH **Settings → Plugin Market → Indexes** 添加索引 URL：
   ```
   https://raw.githubusercontent.com/firemen20/dsh-workbuddy-dual-site/main/plugin-market.json
   ```
2. 打开 **Discover** 标签，搜索 `WorkBuddy dual-site`（中文界面搜 `WorkBuddy 双站`），即可看到本插件的标题、描述与图标；
3. 点击安装，DSH 会按索引里固定的 commit 安装 (`git+https://…#<commit>`)。

> 索引内容是第三方声明；安装仍由 `plugin_manager` 执行并保留其审批。你也可以让 agent 用 `plugin_market` 工具只读浏览该索引。

### 方式三：作为 CLI 使用（无需安装依赖）

```bash
npx dsh-workbuddy-dual-site --help
```

或从源码运行：

```bash
git clone https://github.com/firemen20/dsh-workbuddy-dual-site.git
cd dsh-workbuddy-dual-site
node bin/cli.mjs --help
```

## 使用方法

### 第 1 步：搭建国内站独立桥

1. 把官方 `workbuddy-to-dsh/bridge/` 目录复制到独立目录（例如 `workbuddy-cn-bridge/`）。
2. 复制本项目的 `.env.example` 为独立目录下的 `.env`，按需修改：
   - `WORKBUDDY_PORT`：选一个未占用的端口（示例 `<CN_PORT>`）；
   - `WORKBUDDY_DATA_DIR` / `WORKBUDDY_CREDENTIAL_DIR` / `WORKBUDDY_STATE_FILE`：指向该独立目录内的路径（**不要**指向国际站的数据目录）；
   - `WORKBUDDY_LOGIN_REGION=cn`、`WORKBUDDY_CREDENTIAL_SOURCE=plugin`；
   - `WORKBUDDY_LOCAL_TOKEN`：换成你自己的随机令牌。
3. 修正复制过来的桥脚本导入路径：把 `workbuddy-bridge.mjs` 中的 `import '../lib/tps.mjs'` 改为 `./lib/tps.mjs`，并将 `tps.mjs` 放到新目录的 `lib/` 下。
4. 新建 `start.mjs`：先加载 `.env`，再 `await import('./workbuddy-bridge.mjs')`。
5. 启动桥（后台常驻）：`node start.mjs`。

### 第 2 步：设备码登录国内站账号

```bash
curl -X POST http://127.0.0.1:<CN_PORT>/v1/auth/device \
  -H "Authorization: Bearer <你的本地token>" \
  -H "Content-Type: application/json" \
  -d '{"region":"cn","open":false}'
```

- 用浏览器打开返回的 `url`，完成账号授权；
- 用 `GET http://127.0.0.1:<CN_PORT>/v1/auth/device?state=<state>` 查询，返回 `status:"ready"` 即登录成功。

### 第 3 步：生成 provider patch

```bash
npx dsh-workbuddy-dual-site generate \
  --patch  <你的 DSH 配置目录>/profiles/<profile>/cordis.patch.yml \
  --credentials <你的 DSH 配置目录>/.credentials.yaml \
  --port <CN_PORT> --token-env WBCN_LOCAL_TOKEN
```

行为说明：
- 自动先备份 `<patch>.bak-<时间戳>`；
- 幂等：若 patch 中已存在 `workbuddy-cn` 则跳过（加 `--force` 强制删除旧块后重插）；
- 仅向 `.credentials.yaml` 的 `refs:` 段补一个 `WBCN_LOCAL_TOKEN: ""` 占位，**需你自行填入第 1 步的本地 token**。

刷新 DSH 模型选择器，应出现「**WorkBuddy CN (国内站)**」分组（HMR 即时生效，不要重启）。

### 第 4 步：验证

```bash
# 桥健康检查
npx dsh-workbuddy-dual-site verify-cn --url http://127.0.0.1:<CN_PORT>

# 真实调用（可选）
curl http://127.0.0.1:<CN_PORT>/v1/chat/completions \
  -H "Authorization: Bearer <你的本地token>" -H "Content-Type: application/json" \
  -d '{"model":"<某个国内站模型>","messages":[{"role":"user","content":"hi"}],"stream":false}'
```

## 多账号切换

切换是**手动**的（仅在触发 429 限流时由插件自动换账号）。

```bash
# 列出账号
curl http://127.0.0.1:<PORT>/v1/auth/credentials -H "Authorization: Bearer <本地token>"

# 切换到指定 uid
curl -X POST http://127.0.0.1:<PORT>/v1/auth/active \
  -H "Authorization: Bearer <本地token>" -H "Content-Type: application/json" \
  -d '{"uid":"<目标uid>"}'
```

- 国际站另有控制台图形界面（端口由 `workbuddy-to-dsh` 配置，官方默认 8792）。
- `<PORT>` 填对应站点的桥端口。

### ⚠️ 关键坑：反复登录仍是同一个账号

WorkBuddy 的账号身份 = **邮箱**。用不同的 GitHub/Google 账号但绑定**同一个邮箱**，WorkBuddy 服务端仍识别为同一 uid，凭据会互相覆盖。判断方法：看 `/v1/auth/credentials` 返回的 uid 是否变化；若不变，说明是同一邮箱身份——清 cookie、换浏览器 profile 都无效，必须换**绑定不同邮箱**的账号。

### DSH 界面只看到一个账号？

DSH 的 `/workbuddy/status` 有两个字段：`bridgeAccount`（plugin 当前账号，可切换）与 `desktopAccount`（桌面登录文件里的账号，固定）。侧边栏常显示 desktop 账号，看起来"少一个"属正常现象；账号列表以 `/v1/auth/credentials` 为准。

## 命令与 API 参考

**CLI：**
| 命令 | 说明 |
|---|---|
| `generate --patch <path> [--credentials <path>] [--port <n>] [--token-env <name>] [--models id:name,...] [--force]` | 生成/插入 `workbuddy-cn` provider，自动备份、幂等 |
| `verify-cn --url <url>` | 探测国内站桥可用性（GET `/v1/models`） |
| `--help` / `-h` | 显示帮助 |

**桥 HTTP API（两站通用）：**
| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/v1/auth/device` | 发起设备码登录，body `{"region":"cn"|"global"}` |
| GET | `/v1/auth/device?state=<state>` | 查询登录状态（`pending` / `ready`） |
| GET | `/v1/auth/credentials` | 列出账号与当前 activeUid |
| POST | `/v1/auth/active` | 切换账号，body `{"uid":"..."}` |
| GET | `/v1/models` | 列出可用模型 |
| POST | `/v1/chat/completions` | 聊天补全（OpenAI 兼容） |

## 常见问题与排错

| 现象 | 原因与处理 |
|---|---|
| 模型全部消失、只剩默认一个 | patch 被整体 YAML 序列化破坏了缩进/注释。用备份 `.bak-<时间戳>` 逐字节恢复；本项目的生成器只做文本 splice，不会导致此问题 |
| 改完 patch 没生效 | DSH HMR 有短暂延迟；刷新模型选择器。不要用"进程启动早于文件修改"当重启理由 |
| 登录一直回到同一账号 | 同一邮箱的不同第三方登录 = 同一 uid。换绑定不同邮箱的账号 |
| `verify-cn` 连不上 | 桥未启动或端口不对；检查 `node start.mjs` 与 `.env` 的 `WORKBUDDY_PORT` |
| `401 Bad credentials`（GitHub） | 用于发布的 token 过期/无效，重新生成 |

## 安全与隐私

- 本项目任何文件都不含账号、token、邮箱、昵称、内网 IP 或个人路径；仅包含公开服务域名与仓库自身地址。
- `generate` 只向你本地 `.credentials.yaml` 写入一个空的环境变量名占位，token 值由你填写，不经过本项目代码。
- 请勿在 issue / PR 中粘贴任何 token、`.cred` 文件或桌面登录文件内容。漏洞请通过 GitHub Security Advisories 私下报告。

## 项目结构

```
dsh-workbuddy-dual-site/
├── bin/cli.mjs              # CLI 入口（generate / verify-cn）
├── lib/generate.mjs         # 安全的文本级 patch 生成器（核心）
├── lib/index.js             # DSH bundle 入口（Host apply）
├── locale/en.json, zh.json  # 插件名称/描述的本地化元数据
├── icon.svg                 # 插件图标（原创）
├── docs/                    # 深度文档（架构决策 / patch 编辑纪律）
├── tests/check-patch.mjs    # 生成器结构与幂等性测试
├── cordis.patch.yml         # DSH bundle patch
├── .env.example             # 国内站独立桥配置模板
├── README.md / README.en.md # 中英文文档
└── .github/                 # issue/PR 模板、SECURITY、CI
```

## 贡献与许可证

欢迎 issue 与 PR，提交前请运行 `npm run lint` 与 `npm test`。任何 patch 相关改动都必须保持文本级 splice，不得引入整体 YAML 序列化。

本项目以 [MIT](LICENSE) 协议开源。
