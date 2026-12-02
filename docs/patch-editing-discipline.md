# Patch 编辑纪律：一次"所有模型消失"事故的复盘

> 本文解释为什么本项目的生成器只做文本级 splice，并明确列出绝对不能做的事。这些规则来自一次真实事故，违反其中任何一条都可能再次触发同样的问题。

## 1. 事故经过

某次给另一台机器的 DSH 合并模型配置时，用 Python 的 `yaml.safe_load` 读入 `cordis.patch.yml`，合并 provider 字典后，用 `yaml.safe_dump` 整体写回。

结果：DSH 里**所有模型瞬间消失，只剩默认的一个**。

原因不是合并逻辑错了，而是**写回方式**错了。

## 2. 为什么 `yaml.safe_dump` 会毁掉 patch

`cordis.patch.yml` 不是"数据文件"，而是**带格式的配置文件**。DSH 加载器对它的文本结构敏感：

| 特征 | safe_dump 会做什么 | 后果 |
|---|---|---|
| models 列表项缩进（`models:` 键 + 2 空格） | 改成与键对齐或统一缩进 | DSH 解析出的 provider 模型结构错误 |
| flow style（`- { … }`） | 转成 block style | 结构语义可能变化 |
| 注释 | 全部丢失 | 人类可读性与意图信息丢失 |
| `!!js` 自定义标签 | 当成普通字符串或报错 | 依赖它的条目失效 |
| 键顺序 / 空行 | 重排、压缩 | 便于 diff 的格式被破坏 |

PyYAML 能"成功解析"改写后的文件——这正是陷阱所在：**解析器容忍缩进变化，但 DSH 的加载路径不容忍**。只看 `yaml.safe_load` 通过就宣布成功，是错误的安全感。

## 3. 正确的方法：文本级 splice

### 3.1 原则

1. **永远先备份**：写入前生成 `.bak-<时间戳>`，可逐字节恢复。
2. **只动该动的部分**：定位 `providers:` 行，在其后插入新 provider 文本块，其余字节原样保留。
3. **缩进跟随实际结构**：先探测 `providers:` 的缩进，provider 键缩进 = 它 + 2，models 项再 + 2。不硬编码缩进值。
4. **幂等**：已存在同名 provider 就跳过；`--force` 才删除旧块重写。
5. **特殊字符处理**：显示名含 `: ` 等 YAML 敏感字符时用引号包裹，避免 `mapping values are not allowed here`。

### 3.2 本项目的实现

`lib/generate.mjs` 提供了这些原语：

- `findProvidersInsertionPoint(text)` → `{ pos, indent }`：找到 `providers:` 行尾与实际缩进；
- `renderProviderBlock({ _indent, ... })`：按传入缩进渲染 provider 块；
- `hasProvider(text, id)` / `removeProviderBlock(text, id)`：任意缩进下识别/删除同名 provider；
- `addProviderToPatch(...)`：备份 + splice + 写回，幂等/force 两种模式；
- `addCredentialRef(...)`：只向 `.credentials.yaml` 的 `refs:` 补一个空变量名，不写 token 值。

`tests/check-patch.mjs` 用断言锁住了这些行为：缩进正确（含 4/8 空格两种 providers 缩进）、模型数正确、幂等、备份生成、不改动已有 provider。

### 3.3 验证三件套

改完 patch 后，按强度依次验证：

1. **结构验证**：`tests/check-patch.mjs` 全绿；
2. **DSH 加载验证**：
   ```bash
   node <dsh>/lib/bin.js --profile headless --patch <目标patch> --dump-config
   ```
   - 必须 exit=0，且输出含 `workbuddy-cn` 与目标模型；
   - desktop profile 被 Electron 独占时 CLI 会报 `managed exclusively by the Electron application`，用 `--profile headless --patch <desktop patch>` 绕过；
   - Electron 内置 app.asar 里的 bin.js 路径通常不存在，用全局 npm 安装的那份 CLI。
3. **界面验证（最强）**：用户肉眼在模型选择器里看到「WorkBuddy CN (国内站)」分组。GUI 截图常因鉴权拿不到，用户确认最可靠。

## 4. 关于 HMR：不要重启

DSH 的配置热重载（HMR）常驻监听 patch 文件：

- 写坏 patch → 模型**当场**消失；
- 写回正确 patch → 模型**当场**恢复；
- watcher 与"进程启动时间"无关。

因此：

- ❌ 不要因为"GUI 进程启动时间早于文件修改时间"就判定需要重启；
- ❌ 不要拿几天/几周前的旧日志（如 `config reload failed`）当本次故障证据——先核对时间戳；
- ❌ 不要为验证而 kill DSH GUI 进程——当前会话可能就跑在它里面，杀进程会中断对话，而且完全没必要。

## 5. 反面证据清单

以下东西**不能**作为"配置已生效"的证据：

- 会话缓存/对话历史里出现的 `workbuddy-cn`、`8791` 等字符串——那只是文本记录；
- `yaml.safe_load` 解析通过；
- 旧日志文件里的字样；
- "进程启动比文件修改早"的推断。

只有第 3 节的三件套（尤其 dump-config 与肉眼确认）算数。

## 6. 事故恢复流程

如果 patch 已被改坏：

1. 立刻停止继续写入；
2. 用改动前的 `.bak-<时间戳>` 逐字节恢复：
   ```powershell
   Copy-Item <patch>.bak-<ts> <patch> -Force
   (Get-FileHash <patch>).Hash -eq (Get-FileHash <patch>.bak-<ts>).Hash
   ```
3. 本机/远端、desktop/web profile、`.credentials.yaml` 各自恢复到**各自的**备份（别拿 A 的备份恢复 B）；
4. 因为 HMR，恢复后模型立即回来，不用重启；
5. 用 `--dump-config` 确认 provider 数恢复。
