/**
 * workbuddy-cn provider patch 生成器。
 *
 * 设计原则（来自真实事故，务必遵守）：
 *  1. 纯文本 splice —— 绝不解析后 yaml.safe_dump 整个文件。DSH 的
 *     cordis.patch.yml 混用 flow/block style、注释与 !!js 标签，整体序列化会
 *     改变缩进导致模型全部消失。
 *  2. 先备份 —— 写入前生成 .bak-<时间戳>。
 *  3. 幂等 —— 已存在目标 provider 时默认跳过（除非 --force）。
 *  4. 不碰凭据内容 —— 只在 .credentials.yaml 的 refs: 段补一个 env 变量名，
 *     值由用户自己填；token 绝不写进本项目的任何文件。
 */

import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** 默认国内站模型（文本/推理主力，剔除 default/auto/视频）。 */
export const DEFAULT_CN_MODELS = [
  ['deepseek-v4-pro', 'DeepSeek V4 Pro (WorkBuddy CN)'],
  ['deepseek-v4-flash', 'DeepSeek V4 Flash (WorkBuddy CN)'],
  ['deepseek-v4.1-flash', 'DeepSeek V4.1 Flash (WorkBuddy CN)'],
  ['deepseek-v3-2-volc', 'DeepSeek V3.2 (WorkBuddy CN)'],
  ['minimax-m2.5', 'MiniMax M2.5 (WorkBuddy CN)'],
  ['minimax-m2.7', 'MiniMax M2.7 (WorkBuddy CN)'],
  ['glm-5.4', 'GLM 5.4 (WorkBuddy CN)'],
  ['glm-5.3', 'GLM 5.3 (WorkBuddy CN)'],
  ['glm-5.2', 'GLM 5.2 (WorkBuddy CN)'],
  ['glm-5.0', 'GLM 5.0 (WorkBuddy CN)'],
  ['kimi-k3-1', 'Kimi K3.1 (WorkBuddy CN)'],
  ['kimi-k2.5', 'Kimi K2.5 (WorkBuddy CN)'],
  ['kimi-k2-thinking', 'Kimi K2 Thinking (WorkBuddy CN)'],
  ['hunyuan-chat', 'Hunyuan Chat (WorkBuddy CN)'],
  ['hy4-preview-x', 'HY4 Preview X (WorkBuddy CN)'],
  ['hy4std', 'HY4 Std (WorkBuddy CN)'],
  ['hy4flash', 'HY4 Flash (WorkBuddy CN)'],
  ['hunyuan-2.0-thinking', 'Hunyuan 2.0 Thinking (WorkBuddy CN)'],
  ['step-5', 'Step 5 (WorkBuddy CN)'],
];

/** 渲染 provider 块。缩进严格匹配 DSH 现有 provider（键 6 空格，models 项 10 空格）。 */
export function renderProviderBlock({
  id = 'workbuddy-cn',
  displayName = 'WorkBuddy CN (国内站)',
  apiKeyEnv = 'WBCN_LOCAL_TOKEN',
  baseURL = 'http://127.0.0.1:8791/v1', // 示例默认端口；实际使用请传你的独立桥地址
  models = DEFAULT_CN_MODELS,
  contextWindow = 200000,
  maxTokens = 32000,
  _indent = '    ', // providers: 的缩进；provider 键缩进 = _indent + 2
} = {}) {
  const i1 = _indent + '  ';       // provider 键
  const i2 = i1 + '  ';            // provider 子键
  const i3 = i2 + '  ';            // models 项
  const i4 = i3 + '  ';            // models 子键
  const lines = [
    `${i1}${id}:`,
    `${i2}displayName: ${displayName}`,
    `${i2}apiKeyEnv: ${apiKeyEnv}`,
    `${i2}api: openai-completions`,
    `${i2}baseURL: ${baseURL}`,
    `${i2}models:`,
  ];
  for (const [mid, name] of models) {
    const display = String(name).includes(': ') ? JSON.stringify(name) : name;
    lines.push(`${i3}- id: ${mid}`);
    lines.push(`${i4}name: ${display}`);
    lines.push(`${i4}contextWindow: ${contextWindow}`);
    lines.push(`${i4}maxTokens: ${maxTokens}`);
  }
  return lines.join('\n') + '\n';
}

/** 定位 providers: 后的插入点：返回 { pos, indent }，或 null（未找到）。 */
export function findProvidersInsertionPoint(text) {
  // 匹配任意缩进的 "providers:"；provider 行的缩进 = providers 缩进 + 2。
  const m = /^(\s*)providers:\s*$/m.exec(text);
  if (!m) return null;
  return { pos: m.index + m[0].length, indent: m[1] }; // 行尾（含换行）之后
}

/** 判断 patch 中是否已有该 provider（文本级、无 YAML 依赖，任意缩进）。 */
export function hasProvider(text, id) {
  return new RegExp(`^\\s+${escapeRe(id)}:\\s*$`, 'm').test(text);
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function backup(path) {
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const bak = `${path}.bak-${ts}`;
  copyFileSync(path, bak);
  return bak;
}

/**
 * 把 workbuddy-cn provider 插入 patch。
 * @returns {{changed:boolean, backup?:string, reason?:string, insertedLines?:number}}
 */
export function addProviderToPatch(patchPath, opts = {}) {
  const { force = false } = opts;
  const abs = resolve(patchPath);
  if (!existsSync(abs)) throw new Error(`patch 不存在: ${abs}`);
  let text = readFileSync(abs, 'utf8');
  if (hasProvider(text, opts.id || 'workbuddy-cn')) {
    if (!force) return { changed: false, reason: 'provider 已存在（幂等跳过，用 --force 强制重写）' };
    // force: 删除旧的整块（从 provider 行到下一个同级 6 空格键或 EOF）
    text = removeProviderBlock(text, opts.id || 'workbuddy-cn');
  }
  const point = findProvidersInsertionPoint(text);
  if (!point) throw new Error('未找到 "providers:" 插入点，请确认这是 llm-pi-ai 的 patch');
  // 渲染块跟随实际缩进：provider 键 = providers 缩进 + 2 空格。
  const block = renderProviderBlock({ ...opts, _indent: point.indent });
  const bak = backup(abs);
  const next = text.slice(0, point.pos) + '\n' + block.replace(/\n$/, '') + '\n' + text.slice(point.pos);
  writeFileSync(abs, next, 'utf8');
  return { changed: true, backup: bak, insertedLines: block.split('\n').length - 1 };
}

/** 删除一个 provider 块（同级 id 行到下一个同级键/EOF），缩进自适应。 */
export function removeProviderBlock(text, id) {
  const re = new RegExp(`^(\\s+)${escapeRe(id)}:\\s*\\n`, 'm');
  const m = re.exec(text);
  if (!m) return text;
  const indent = m[1];
  const start = m.index;
  const after = start + m[0].length;
  const rest = text.slice(after);
  const nextRe = new RegExp(`^${escapeRe(indent)}[a-zA-Z0-9_-]+:`, 'm');
  const next = nextRe.exec(rest);
  const end = next ? after + next.index : text.length;
  return text.slice(0, start) + text.slice(end);
}

/**
 * 在 .credentials.yaml 的 refs: 段补 apiKeyEnv（只加 key，不写值）。
 */
export function addCredentialRef(credPath, apiKeyEnv = 'WBCN_LOCAL_TOKEN') {
  const abs = resolve(credPath);
  if (!existsSync(abs)) return { changed: false, reason: '凭据文件不存在，跳过（请手动添加）' };
  let text = readFileSync(abs, 'utf8');
  if (new RegExp(`^\\s{2}${escapeRe(apiKeyEnv)}:`, 'm').test(text)) {
    return { changed: false, reason: 'ref 已存在' };
  }
  const m = /^refs:\s*$/m.exec(text);
  if (!m) return { changed: false, reason: '未找到 refs: 段，请手动添加' };
  const bak = backup(abs);
  const insert = m.index + m[0].length;
  const next = text.slice(0, insert) + `\n  ${apiKeyEnv}: ""  # TODO: 填入国内站桥的本地 token` + text.slice(insert);
  writeFileSync(abs, next, 'utf8');
  return { changed: true, backup: bak };
}
