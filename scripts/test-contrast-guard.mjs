#!/usr/bin/env node
/* ============================================================
   自测：配色护栏本身会不会失守。

   起因（2026-12-10，/ky-debug）：初版 check-contrast.mjs 只扫两处 token 块里的
   中性静态声明。把 `--dsw-static-neutral-bluish-00: #071321;` 塞进
   `html[data-remielle-dan] body[data-ds-dark-theme]` 这种规则块里，颜色照样被压黑，
   护栏却报「全部通过」——守卫的承诺（整份 theme.css 不许出现中性静态声明）与它的
   覆盖范围不一致。护栏看不见的坏，比没有护栏更危险。

   不变式（对任意输入都成立，不是「这一个例子过了」）：

     1. 未改动的 theme.css 必须通过。永远失败的护栏也会「抓住」一切，不算数。
     2. 在 theme.css 的**任意一个规则块**里插入一条中性静态色声明，护栏必须拒绝。
        做法是遍历生成文件里每一个 `{`（跳过注释里的），逐个注入，全部必须失败。
     3. 缺一条必需别名、或把 Tooltip 底改浅，护栏必须拒绝。
     4. 四档共享可读底必须保留可被滑块覆盖的 alpha 变量，且 token 块里
        不许声明那四个 alpha 覆盖变量。
     5. styles/theme.css 必须等于「拿当前 skin.css 重新生成一次」的结果。
        来源改了却忘了重新生成时，护栏查的是旧文件，修好的配色根本发不出去。

   用法：node scripts/test-contrast-guard.mjs
   退出码 0 = 护栏按预期工作；非 0 = 护栏有洞（或它开始误报）。
   ============================================================ */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const guardPath = join(here, 'check-contrast.mjs');
const themePath = join(root, 'styles', 'theme.css');

const NEUTRAL_DECL = '--dsw-static-neutral-bluish-00: #071321;';
const base = readFileSync(themePath, 'utf8');

/* 找出所有规则块的左花括号位置，注释里的不算。 */
function bracePositions(css) {
  const positions = [];
  let i = 0;
  while (i < css.length) {
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
      continue;
    }
    if (css[i] === '{') positions.push(i);
    i += 1;
  }
  return positions;
}

/** 把给定 css 放进临时工作区，跑一次护栏，返回退出码。 */
function runGuard(css) {
  const dir = mkdtempSync(join(tmpdir(), 'contrast-guard-'));
  try {
    mkdirSync(join(dir, 'styles'), { recursive: true });
    mkdirSync(join(dir, 'scripts'), { recursive: true });
    copyFileSync(guardPath, join(dir, 'scripts', 'check-contrast.mjs'));
    writeFileSync(join(dir, 'styles', 'theme.css'), css, 'utf8');
    const result = spawnSync(process.execPath, [join(dir, 'scripts', 'check-contrast.mjs')], { stdio: 'ignore' });
    /* status 为 null 表示子进程压根没跑起来（或被杀）。那属于自测自身的问题，
       不能算成「护栏拒绝了」——早先这里会把这种失败误判成通过。 */
    if (result.error) throw new Error(`护栏没能运行：${result.error.message}`);
    if (result.status === null) throw new Error('护栏没有正常结束（被信号终止？）');
    return result.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const failures = [];
const check = (name, ok, detail) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${detail ?? ''}`}`);
  if (!ok) failures.push(name);
};

/* 1. 基线：不改动必须通过。 */
console.log('基线');
check('未改动的 theme.css 通过', runGuard(base) === 0, '护栏在干净文件上报错');

/* 2. 任意规则块注入中性静态声明，必须拒绝。 */
const positions = bracePositions(base);
const missed = [];
for (const position of positions) {
  const mutated = `${base.slice(0, position + 1)}\n  ${NEUTRAL_DECL}${base.slice(position + 1)}`;
  if (runGuard(mutated) === 0) missed.push(base.slice(0, position).split('\n').length);
}
check(
  `任意规则块注入中性静态声明均被拒绝（${positions.length} 处）`,
  missed.length === 0,
  `漏掉 ${missed.length} 处，原文件行号：${missed.slice(0, 6).join(', ')}${missed.length > 6 ? ' …' : ''}`,
);

/* 3. 其他回归也必须拒绝。 */
console.log('其他回归');
const withoutAlias = base.replace(/^\s*--dsw-alias-card-fill:.*\n/m, '');
check('删掉必需别名 card-fill 被拒绝', runGuard(withoutAlias) !== 0);

const lightTooltip = base.replace(/--dsw-alias-tooltip-bg:\s*[^;]+;/, '--dsw-alias-tooltip-bg: #F8F3F5;');
check('Tooltip 底改浅被拒绝', runGuard(lightTooltip) !== 0);

const strayRule = `${base}\nhtml[data-remielle-dan] .stray { ${NEUTRAL_DECL} }\n`;
check('文件末尾新增规则注入静态声明被拒绝', runGuard(strayRule) !== 0);

/* 2026-12-12：亮底回归自身的负例。若这四条中任何一条能通过，
   说明护栏在亮壁纸这件事上又瞎了。 */
const transparentBase = base.replaceAll(
  '--dsw-alias-bg-base: var(--remielle-surface-main);',
  '--dsw-alias-bg-base: transparent;',
);
check('主区共享底色退回透明被拒绝', runGuard(transparentBase) !== 0);

const dimTertiary = base.replace(/--dsw-alias-label-tertiary:\s*[^;]+;/g, '--dsw-alias-label-tertiary: #8997A7;');
check('弱色退回旧值被拒绝', runGuard(dimTertiary) !== 0);

const transparentInput = base.replace(/--dsw-specific-input-major:\s*[^;]+;/g, '--dsw-specific-input-major: transparent;');
check('输入卡底过透被拒绝', runGuard(transparentInput) !== 0);

const withoutSideSurface = base.replace(/--remielle-surface-side:\s*[^;]+;/g, '');
check('删掉共享 side 底被拒绝', runGuard(withoutSideSurface) !== 0);

/* 2026-12-14：四档 alpha 可调之后新增的两条。第一条若通过，滑块就改不动
   对应底色；第二条若通过，body 下的菜单/弹窗会永远读 CSS 回退值。 */
const solidSurface = base.replaceAll(
  '--remielle-surface-main: rgba(8, 15, 28, var(--remielle-surface-main-alpha, 0.86));',
  '--remielle-surface-main: rgba(8, 15, 28, 0.86);',
);
check('主区底色写死、无法被滑块覆盖被拒绝', runGuard(solidSurface) !== 0);

const declaredAlpha = base.replaceAll(
  '--remielle-surface-side: rgba(8, 15, 28, var(--remielle-surface-side-alpha, 0.78));',
  '--remielle-surface-side: rgba(8, 15, 28, var(--remielle-surface-side-alpha, 0.78));\n  --remielle-surface-side-alpha: 0.78;',
);
check('在 token 块里声明 alpha 覆盖变量被拒绝', runGuard(declaredAlpha) !== 0);

/* 4. 源与产物一致。 */
const buildDir = mkdtempSync(join(tmpdir(), 'contrast-build-'));
let rebuilt = '';
try {
  mkdirSync(join(buildDir, 'scripts'), { recursive: true });
  mkdirSync(join(buildDir, 'zzz-remielle-dan'), { recursive: true });
  copyFileSync(join(here, 'build-theme-css.mjs'), join(buildDir, 'scripts', 'build-theme-css.mjs'));
  for (const file of ['skin.css', 'patches.css']) {
    copyFileSync(join(root, 'zzz-remielle-dan', file), join(buildDir, 'zzz-remielle-dan', file));
  }
  const result = spawnSync(process.execPath, [join(buildDir, 'scripts', 'build-theme-css.mjs')], { stdio: 'ignore' });
  if (result.error) throw new Error(`生成脚本没能运行：${result.error.message}`);
  if (result.status !== 0) throw new Error('生成脚本执行失败');
  rebuilt = readFileSync(join(buildDir, 'styles', 'theme.css'), 'utf8');
} finally {
  rmSync(buildDir, { recursive: true, force: true });
}
check(
  'theme.css 与重新生成的结果逐字一致',
  rebuilt === base,
  'skin.css 改了没重新生成？跑 node scripts/build-theme-css.mjs',
);

console.log('');
if (failures.length) {
  console.log(`✗ ${failures.length} 项不符合预期：${failures.join('；')}`);
  process.exit(1);
}
console.log(`✓ 护栏按预期工作（基线 + ${positions.length} 处注入 + 9 类回归 + 源产物一致）`);
