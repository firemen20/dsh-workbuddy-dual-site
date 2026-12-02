# 架构决策：为什么是"配置生成器"而不是 DSH 插件

> 本文记录 dsh-workbuddy-dual-site 最核心的设计权衡。这份决策来自一次真实事故与反复验证，不是纸上谈兵。

## 1. 问题

WorkBuddy 有两个站点：国际站（`www.workbuddy.ai`）和国内站（`copilot.tencent.com`）。官方插件 `workbuddy-to-dsh` 只接了国际站。需求是让一个 DSH 实例里同时能用两站的模型，且各自多账号切换。

最直觉的方案是：仿照官方插件，再写一个 `workbuddy-cn-to-dsh` 插件，用 `ctx.llm.registerAdapter()` 注册国内站 adapter。但这条路径最终被否决。

## 2. 被否决的方案：独立 adapter 插件

### 2.1 重启问题（决定性因素）

DSH 加载一个新的 bundle/plugin 需要重启或至少重新装载插件系统。而：

- 本次开发/配置过程中，DSH 正在承载当前的 AI 会话本身；
- 重启会中断会话，丢失上下文，甚至可能在半途打断文件写入；
- 用户输入"帮我接入"的当下，期望的是即刻可见的结果。

相比之下，DSH 对 `cordis.patch.yml` 有 **HMR 热重载**：文件一改，配置立即重新加载，模型选择器当场刷新，**无需重启、不中断会话**。这是选用 patch 路线的根本理由。

### 2.2 与官方插件的耦合与冲突

- 官方 `workbuddy-to-dsh` 已经占用了 `workbuddy` provider 和一批桥端口/进程管理约定；
- 再写一个 adapter 插件，容易在 provider 命名、桥进程生命周期、凭据存储上和官方插件相互干扰；
- "不动国际站"是硬约束——独立 adapter 方案很难保证零影响。

### 2.3 凭据安全风险

adapter 插件通常会把 token/账号逻辑接进插件运行时。这意味着：
- 插件代码需要读、存凭据；
- 一旦插件有 bug 或配置失误，凭据可能被写进日志、patch 或错误的文件；
- 开源项目里放这样的代码，需要极高强度的审计。

配置生成器方案里，token **完全不经过本项目代码**：生成器只向 `.credentials.yaml` 写一个空的变量名占位，值由用户自己填。

## 3. 采用的方案：文本级 splice 的 patch 生成器

### 3.1 工作方式

```
用户运行 generate CLI
   ↓
读取用户自己的 cordis.patch.yml（纯文本）
   ↓
备份 → 在 "providers:" 行后按文本插入 workbuddy-cn 块 → 写回
   ↓
DSH HMR 检测文件变化 → 配置重载 → 模型选择器出现新分组
```

`workbuddy-cn` 是一个 **OpenAI 兼容 provider**（`api: openai-completions`），指向国内站独立桥的 `/v1`。它不需要任何自定义 adapter 代码——DSH 的 llm-pi-ai 原生支持 OpenAI 兼容端点。

### 3.2 为什么必须是"文本级 splice"

DSH 的 `cordis.patch.yml` 不是普通的可 round-trip YAML：

- 混用 flow style（`- { … }`）和 block style；
- 含注释、`!!js` 自定义标签；
- 对缩进敏感（provider 的 `models` 列表项缩进必须是层级 + 2 空格）。

一旦用 `yaml.safe_dump` 之类整体序列化：
- 缩进被改 → DSH 加载失败 → **所有模型消失，只剩默认一个**；
- flow style 被转 block、注释被吞、`!!js` 被破坏。

因此生成器严格限定为"找到 `providers:` 行 → 在其后插入一段格式正确的文本 → 其余字节不动"，并在写入前自动备份。

### 3.3 幂等与可恢复

- 幂等：检测到已存在 `workbuddy-cn` 就跳过；`--force` 才删除旧块重写；
- 可恢复：每次写入都留 `.bak-<时间戳>`，出问题逐字节恢复；
- 可验证：可用 DSH CLI 的 `--dump-config` 确认解析出的 provider/模型正确。

## 4. 两站并存的数据流

```
WorkBuddy 国际站账号 ──桌面登录/官方设备码──> 官方桥 :<INTL_PORT> ──原生 adapter──> provider "workbuddy"    ─┐
                                                                                                            ├─> DSH 模型选择器
WorkBuddy 国内站账号 ──独立桥设备码登录──> 独立桥 :<CN_PORT> ──OpenAI /v1──> provider "workbuddy-cn" ─┘
```

两站隔离点：
| 维度 | 国际站 | 国内站 |
|---|---|---|
| 桥进程 | 官方插件管理 | 用户独立启动 |
| 数据目录 | 官方目录 | 独立目录 |
| 凭据文件 | 官方目录 | 独立目录（按 uid 存储，避免同 uid 跨区覆盖） |
| token | 官方管理 | 用户自定 |
| login region | global | cn |
| provider | `workbuddy` | `workbuddy-cn` |

凭据之所以必须放在**不同目录**：桥的凭据按 uid 哈希命名（`<sha256(uid)前24hex>.cred`），若两站共用一个目录，同一个 uid 跨区登录会互相覆盖。隔离目录是硬要求。

## 5. 多账号切换的语义

切换是**手动**的：调用 `POST /v1/auth/active {"uid":"..."}` 改变当前桥用哪个账号供能。触发 429 限流时插件会自动换账号，除此之外不自动切。

一个常见困惑：DSH 的 `/workbuddy/status` 同时暴露 `bridgeAccount` 和 `desktopAccount`。前者是 plugin 当前账号（可切），后者是桌面登录文件里的账号（固定）。侧边栏显示的是后者，因此"界面只看到一个账号"是显示层面的现象，真实账号列表以 `/v1/auth/credentials` 为准。

关键陷阱：WorkBuddy 账号身份 = **邮箱**。同一个邮箱绑定的不同 GitHub/Google 登录会映射到同一 uid，无法形成两个账号。要加第二个账号，必须用绑定**不同邮箱**的身份。这不是本项目的限制，而是 WorkBuddy 服务端的身份模型。

## 6. 权衡总结

| 维度 | 独立 adapter 插件 | 配置生成器（本项目） |
|---|---|---|
| 是否重启 DSH | 需要（致命） | 不需要（HMR） |
| 是否中断当前会话 | 会 | 不会 |
| 与国际站插件冲突风险 | 高 | 低（只插一个 provider） |
| 凭据是否经过本项目代码 | 是 | 否 |
| 实现复杂度 | 高（adapter 全生命周期） | 低（文本 splice + 模板） |
| 开源审计面 | 大 | 小 |
| 可恢复性 | 依赖插件卸载/回滚 | `.bak` 逐字节恢复 |

结论：在"当前会话就跑在 DSH 里、且要求不中断"这个具体约束下，配置生成器是明显更优解。

## 7. 已知取舍与后续

- 独立桥用后台方式启动，机器重启后需要重新拉起（可选加开机自启）。
- 国内站模型列表硬在生成器默认值里（19 个常用模型）；用户可用 `--models` 自定义，或从桥的 `/v1/models` 拉取后生成。
- 本方案依赖 DSH 的 HMR 行为；若某个 DSH 版本改动了 HMR 机制，需要重新验证。
