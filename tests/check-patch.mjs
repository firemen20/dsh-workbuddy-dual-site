/**
 * 校验生成器输出的结构：独立的样例 patch 上插入 workbuddy-cn，
 * 确认幂等、缩进、模型数，且不改动官方 provider。
 */
import { renderProviderBlock, addProviderToPatch, hasProvider, findProvidersInsertionPoint, DEFAULT_CN_MODELS } from '../lib/generate.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sample = `# sample patch\n- insert:\n    - id: llm-pi-ai\n      config:\n        providers:\n          omniroute:\n            displayName: OmniRoute\n            models:\n              - id: x\n                name: X\n`;
const dir = mkdtempSync(join(tmpdir(), 'dsdual-'));
const p = join(dir, 'cordis.patch.yml');
writeFileSync(p, sample, 'utf8');

let ok = true;
function check(cond, msg) { console.log(`${cond ? 'OK' : 'FAIL'} ${msg}`); if (!cond) ok = false; }

const block = renderProviderBlock(); // 默认 providers 缩进 4 → provider 6
check(block.includes('      workbuddy-cn:'), 'provider 键 6 空格缩进（默认 4 空格 providers）');
check(block.includes('          - id: deepseek-v4-pro'), 'models 项 10 空格缩进（默认）');
const block8 = renderProviderBlock({ _indent: '        ' }); // 8 空格 providers
check(block8.includes('          workbuddy-cn:'), '缩进自适应：8 空格 providers → provider 10 空格');
check((block.match(/^          - id:/gm) || []).length === DEFAULT_CN_MODELS.length, `模型数=${DEFAULT_CN_MODELS.length}`);
check(findProvidersInsertionPoint(sample)?.pos > 0, '找到 providers: 插入点');

const r = addProviderToPatch(p);
check(r.changed && r.backup, '插入成功且生成备份');
const after = readFileSync(p, 'utf8');
check(hasProvider(after, 'workbuddy-cn'), '插入后能识别 workbuddy-cn');
check(after.includes('omniroute:'), '官方 provider 未被改动');
const r2 = addProviderToPatch(p);
check(!r2.changed, '二次运行幂等跳过');

rmSync(dir, { recursive: true, force: true });
if (!ok) process.exit(1);
