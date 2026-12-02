/**
 * dsh-workbuddy-dual-site —— DSH bundle 入口（Host 侧）。
 *
 * 这是一个「配置生成器 + 文档型」bundle：
 *   - 本身不注册模型 adapter、不改官方条目、不重启 DSH；
 *   - 真正的接入由用户运行 CLI `generate`，把 workbuddy-cn provider
 *     文本级 splice 进自己的 cordis.patch.yml；
 *   - DSH HMR 热重载立即生效，不打断正在运行的会话；
 *   - 不接触任何用户凭据。
 *
 * apply 只做一次加载日志，不注册任何需要清理的资源。
 * 功能命令走 CLI（bin/cli.mjs），不在此注册，避免依赖未核实的运行时 API。
 */
export function apply(ctx) {
  ctx.logger?.info?.(
    '[dsh-workbuddy-dual-site] 双站桥配置生成器已加载；' +
    '运行 CLI `generate` 写入 workbuddy-cn provider，HMR 即刻生效。'
  );
}
