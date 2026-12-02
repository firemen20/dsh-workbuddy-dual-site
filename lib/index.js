/**
 * dsh-workbuddy-dual-site —— DSH bundle 入口。
 *
 * 这是一个「配置生成器 + 文档型」bundle：本身不注册模型路由，也不重启 DSH。
 * 真正接入由用户运行 CLI `generate` 把 workbuddy-cn provider 文本级 splice 进
 * 自己的 cordis.patch.yml，DSH HMR 热重载即刻生效。这样设计的原因：
 *   - 不打断正在运行的 DSH 会话（加载新 adapter bundle 需要重启）；
 *   - 不与官方 workbuddy-to-dsh（国际站）冲突；
 *   - 不接触任何用户凭据。
 *
 * apply(ctx) 仅提供诊断命令，便于在 DSH 内检查状态。
 */
export const name = 'dsh-workbuddy-dual-site';

export function apply(ctx) {
  ctx.on('ready', () => {
    ctx.logger?.info?.('[dsh-workbuddy-dual-site] 双站桥配置生成器已加载（provider 由 CLI generate 写入 patch）');
  });
  // 命令注册是可选的：不同 DSH 版本的 commands 服务形状可能不同，尽量宽松。
  try {
    ctx.inject?.(['commands'], (commands) => {
      if (typeof commands?.register !== 'function') return;
      commands.register({
        name: 'workbuddy.cn',
        description: 'WorkBuddy 双站：国内站桥状态与配置提示',
        input: { hint: 'status | help' },
        async handler({ rawInput }) {
          const arg = String(rawInput || '').trim().split(/\s+/)[0] || 'status';
          if (arg === 'help') {
            return { kind: 'success', text: '运行本地 CLI 生成 provider：\n  npx dsh-workbuddy-dual-site generate --patch <cordis.patch.yml> --credentials <.credentials.yaml>\n详见仓库 README。' };
          }
          return { kind: 'success', text: '请运行 CLI verify-cn 检查国内站桥（把 <CN_PORT> 换成你的实际端口）：\n  npx dsh-workbuddy-dual-site verify-cn --url http://127.0.0.1:<CN_PORT>' };
        },
      });
    });
  } catch { /* commands 服务不可用时静默降级 */ }
}
