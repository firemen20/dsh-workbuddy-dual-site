# Contributing

欢迎 issue 与 PR。

## 开发环境
- Node.js >= 18
- 无需安装依赖（本项目只用 Node 内置模块）

## 提交前检查
```bash
npm run lint
npm test
```

## 重要纪律
- 任何修改 patch 的逻辑都必须是**文本级 splice**，不得引入 YAML 整体序列化（`yaml.safe_dump` 类）——那会导致 DSH 模型全部消失。
- 不得提交任何凭据、token、`.env` 实际内容、`.cred`、`store.key`。
- 涉及 DSH 热重载的行为：不要写"需要重启 DSH"的文档或代码，DSH 用 HMR 即时生效。
