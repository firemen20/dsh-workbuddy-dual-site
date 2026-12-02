#!/usr/bin/env node
/**
 * dsh-workbuddy-dual-site CLI
 *   generate  —— 把 workbuddy-cn provider 文本级 splice 进 DSH patch（自动备份/幂等）
 *   verify-cn —— 探测国内站桥是否可用（GET /v1/models）
 */
import { addProviderToPatch, addCredentialRef, DEFAULT_CN_MODELS } from '../lib/generate.mjs';

function usage() {
  console.log(`dsh-workbuddy-dual-site

用法:
  dsh-workbuddy-dual-site generate --patch <cordis.patch.yml> [--credentials <.credentials.yaml>] \\
      [--port <国内站桥端口>] [--token-env <ENV_NAME>] [--models id:name,...] [--force]

  dsh-workbuddy-dual-site verify-cn --url <国内站桥地址>

说明:
  --port / --url 默认 8791 仅为示例，请改成你自己独立桥实际监听的端口。
  generate 只做文本级插入，绝不 yaml.safe_dump；写入前自动备份。
  token 值不会写进任何本项目文件，只会向 .credentials.yaml 的 refs: 补一个空 key。`);
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { out[key] = next; i++; }
      else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (!cmd || cmd === '--help' || cmd === '-h') { usage(); return; }

  if (cmd === 'generate') {
    if (!args.patch) { console.error('错误: 需要 --patch <cordis.patch.yml>'); process.exit(2); }
    let models = DEFAULT_CN_MODELS;
    if (typeof args.models === 'string') {
      models = args.models.split(',').map(pair => {
        const i = pair.indexOf(':');
        return i < 0 ? [pair.trim(), pair.trim()] : [pair.slice(0, i).trim(), pair.slice(i + 1).trim()];
      }).filter(([id]) => id);
    }
    // 8791 仅是示例默认端口；使用者应按自己独立桥的实际监听端口传入 --port。
    const port = args.port || '8791';
    const tokenEnv = args['token-env'] || 'WBCN_LOCAL_TOKEN';
    const r = addProviderToPatch(args.patch, {
      id: 'workbuddy-cn',
      displayName: 'WorkBuddy CN (国内站)',
      apiKeyEnv: tokenEnv,
      baseURL: `http://127.0.0.1:${port}/v1`,
      models,
      force: !!args.force,
    });
    console.log(`patch: ${r.changed ? `已插入 workbuddy-cn (${r.insertedLines} 行), 备份 ${r.backup}` : r.reason}`);
    if (args.credentials) {
      const c = addCredentialRef(args.credentials, tokenEnv);
      console.log(`credentials: ${c.changed ? `已补 ref ${tokenEnv}, 备份 ${c.backup}` : c.reason}`);
    }
    console.log('提示: patch 由 DSH HMR 热重载，无需重启；请刷新模型选择器确认「WorkBuddy CN (国内站)」分组。');
    return;
  }

  if (cmd === 'verify-cn') {
    // 同上，8791 仅为示例默认，务必按实际桥地址传 --url。
    const url = args.url || 'http://127.0.0.1:8791';
    try {
      const res = await fetch(`${url.replace(/\/$/, '')}/v1/models`, { signal: AbortSignal.timeout(8000) });
      const body = await res.text();
      const n = (JSON.parse(body).data || []).length;
      console.log(`国内站桥 ${url}: HTTP ${res.status}, 模型数 ${n}`);
    } catch (e) {
      console.error(`国内站桥 ${url} 不可用: ${e.message}`);
      process.exit(1);
    }
    return;
  }

  console.error(`未知命令: ${cmd}`); usage(); process.exit(2);
}

main().catch(e => { console.error(e.message); process.exit(1); });
