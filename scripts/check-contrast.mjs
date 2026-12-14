#!/usr/bin/env node
/* ============================================================
   配色护栏：在 styles/theme.css 上做结构检查与对比度检查。

   为什么要有这个脚本：
   0.3.3 及以前，主题把 DSH 的「静态中性色阶」整体反接（00 由最亮改成最暗），
   而 DSH 的别名层有一批 token 直接引用这些静态值。主题自己的 CSS 从不读它们，
   所以只看主题的 token 清单抓不到坏点；坏点表现为 Tooltip / Toast 黑字深底、
   卡片浅底浅字。这类问题不会让任何脚本报错，只会在人眼里「突然看不清」。

   两道闸：
   1. 结构：theme.css 里不许出现中性静态色声明（--dsw-static-neutral-* /
      --dsw-static-neutral-bluish-*），必须存在 10 条解耦用的别名覆盖，
      并且亮底四档 shared surface（main / side / input / overlay）都在。
   2. 对比度：点名的前景 / 背景对，按 WCAG 2.1 的比值算，达不到阈值即失败。
      2026-12-12 起另有一组「亮底」回归：把背景叠在纯白壁纸上，
      检查主区 / 右栏 / 聊天板 / 浮层 / 输入卡的字是否仍有 4.5:1。
      纯白是最坏情况，当前亮色壁纸与默认壁纸的亮部都在这条线以内。

   为什么需要兜底表：这些对里有几对的两个 token 主题并没有定义（Tooltip 的字色、
   悬浮卡整组、选中描边），它们由 DSH 的暗色默认值提供。兜底表就是那几条默认值，
   取自 DSH 0.2.2-rc.5 的 design-platform.css（body[data-ds-dark-theme] 块）与
   dsh-client-ui-theme 的 onboarding 段。**升级 DSH 后要复核这张表**：
   DSH 改了默认值而这里没跟上，脚本会以旧值判定，结论就不可信了。

   用法：node scripts/check-contrast.mjs
   退出码 0 = 全过；非 0 = 有失败项（发布工作流据此拦住坏配色）。
   ============================================================ */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const themePath = join(here, '..', 'styles', 'theme.css');

const ATTR = 'html[data-remielle-dan]';

/* 合成底色：偏亮的深色面板（比主题自己的 bg-layer-2 更亮）。
   浅字压在更亮的底上对比更低，所以用它做保守估计；深字则偏宽松，
   但这几组深字对上的都是浅色状态色，结论不受影响。 */
const BASE = '#26324a';

/* 亮底回归的底色：纯白。主题允许壁纸从 shared surface 的 14%–22% 里透出来，
   所以“最坏情况”是壁纸正好是一块纯白。低于这条线，当前亮色壁纸 /
   默认壁纸的亮部就会重现“白字压白图”。 */
const LIGHT_BASE = '#ffffff';

/* ---- DSH 0.2.2-rc.5 暗色默认值（兜底表，升级 DSH 时复核） ----------------
   静态色：design-platform.css 的 body[data-ds-dark-theme] 块，两套外观取值相同。
   别名：同上；onboarding-* 三条在 dsh-client-ui-theme 的 lib/client.js 内联 CSS 里。 */
const DSH_DEFAULTS = {
  '--dsw-static-neutral-00': 'rgb(255, 255, 255)',
  '--dsw-static-neutral-850': 'rgb(33, 33, 35)',
  '--dsw-static-neutral-bluish-00': 'rgb(255, 255, 255)',
  '--dsw-static-neutral-bluish-300': 'rgb(207, 211, 214)',
  '--dsw-static-neutral-bluish-400': 'rgb(173, 178, 184)',
  '--dsw-static-neutral-bluish-850': 'rgb(44, 44, 46)',
  '--dsw-static-neutral-bluish-950': 'rgb(21, 21, 23)',
  '--dsw-alias-tooltip-label': 'var(--dsw-static-neutral-bluish-00)',
  '--dsw-alias-toast-label': 'var(--dsw-static-neutral-bluish-00)',
  '--dsw-alias-hovercard-bg': 'var(--dsw-static-neutral-bluish-850)',
  '--dsw-alias-hovercard-label-primary': 'var(--dsw-static-neutral-bluish-00)',
  '--dsw-alias-hovercard-label-tertiary': 'var(--dsw-static-neutral-bluish-400)',
  '--dsw-alias-card-fill': 'var(--dsw-static-neutral-850)',
  '--dsw-alias-label-on-color': 'var(--dsw-static-neutral-bluish-00)',
  '--dsw-alias-bg-document-preview': 'var(--dsw-static-neutral-bluish-950)',
  '--dsw-alias-label-document-preview': 'var(--dsw-static-neutral-bluish-300)',
  '--dsw-alias-border-selected': 'var(--dsw-static-neutral-bluish-400)',
};

/* 静态色阶里「表达绝对明暗」的两族。主题不许重映射这两族。
   品牌色（amber / blue / deepseek / green / red）不在此列：它们表达强调色，
   换色相是主题的自由。
   注意：读（var(--dsw-static-neutral-00)）是合法的，禁的只是**声明**。 */
const NEUTRAL_STATIC_DECL = /(--dsw-static-neutral(?:-bluish)?-[a-z0-9-]+)\s*:/g;

/* 结构检查要求存在的 10 条别名覆盖。缺一条就说明「静态色阶恢复」之后
   那一处会在某套外观下退回浅底浅字 / 不可见。 */
const REQUIRED_ALIASES = [
  '--dsw-alias-card-fill',
  '--dsw-alias-card-fill-hover',
  '--dsw-alias-card-tile-fill',
  '--dsw-alias-label-shimmer',
  '--dsw-alias-label-on-color',
  '--dsw-alias-bg-document-preview',
  '--dsw-alias-label-document-preview',
  '--dsw-alias-onboarding-card-fill',
  '--dsw-alias-onboarding-secondary-fill',
  '--dsw-alias-onboarding-checkbox-border',
];

/* 2026-12-12 起的四档共享可读底。缺一档，对应的页面/停靠/浮层会退回透明或
   浅底，亮壁纸下直接不可读；下面的亮底组也会因为找不到变量而失败。 */
const REQUIRED_SURFACES = [
  '--remielle-surface-main',
  '--remielle-surface-side',
  '--remielle-surface-input',
  '--remielle-surface-overlay',
];

/* 2026-12-14 起四档 alpha 由设置页滑块覆盖。每条 surface 必须把 alpha 拆成
   独立的 --remielle-surface-*-alpha，并把默认值放在 var() 的第二个参数里；
   这四个 alpha 变量**不能**出现在 token 块：token 块会同时写到 html 与 body，
   body 上的声明会盖掉运行时写在 html 内联样式上的覆盖，菜单/弹窗就只剩默认值。 */
const SURFACE_ALPHAS = [
  { surface: '--remielle-surface-main', alpha: '--remielle-surface-main-alpha', fallback: '0.86' },
  { surface: '--remielle-surface-side', alpha: '--remielle-surface-side-alpha', fallback: '0.78' },
  { surface: '--remielle-surface-input', alpha: '--remielle-surface-input-alpha', fallback: '0.90' },
  { surface: '--remielle-surface-overlay', alpha: '--remielle-surface-overlay-alpha', fallback: '0.94' },
];

/* 对比度底线。min 是 WCAG 2.1 的比值；非文字（描边）按可见性给 1.5。
   阈值取得比实际值低一截，是为了给「作者后续微调」留空间：
   只要一眼还能读，就不该被这条护栏拦住发版。
   fg / bg 默认拼成 --dsw-alias-<名字>；需要直接点名变量时用 fgVar / bgVar。
   base 省略时叠在 BASE 上；亮底回归组显式给 LIGHT_BASE。 */
const PAIRS = [
  { fg: 'tooltip-label', bg: 'tooltip-bg', min: 4.5, scene: '所有 Tooltip' },
  { fg: 'toast-label', bg: 'toast-bg', min: 4.5, scene: 'Toast' },
  { fg: 'label-primary', bg: 'card-fill', min: 4.5, scene: '交付物卡片 / 计划 / 日程' },
  { fg: 'label-tertiary', bg: 'card-fill', min: 3.0, scene: '卡片上的次级字' },
  { fg: 'hovercard-label-primary', bg: 'hovercard-bg', min: 4.5, scene: '会话悬浮卡' },
  { fg: 'hovercard-label-tertiary', bg: 'hovercard-bg', min: 3.0, scene: '悬浮卡副字' },
  { fg: 'label-on-color', bg: 'state-error-primary', min: 4.5, scene: '错误色块上的字' },
  { fg: 'label-on-color', bg: 'state-warn-primary', min: 4.5, scene: '警告色块上的字' },
  { fg: 'label-document-preview', bg: 'bg-document-preview', min: 4.5, scene: '文档预览' },
  { fg: 'border-selected', bg: 'bg-layer-2', min: 1.5, scene: '选中描边（非文字）' },

  /* ── 亮底回归：叠在纯白壁纸上（2026-12-12）──────────────────────────────
     主区共享页面容器 86%、右栏 / 聊天板 78%、输入卡 90%、浮层 94%。
     阈值取 4.5，与“代表性正文、说明和快捷键”的目标一致；弱色 token 已按
     side 档提亮（tertiary #AEBECD、caption #A3B3C4）。 */
  { fgVar: '--dsw-alias-label-primary', bgVar: '--dsw-alias-bg-base', base: LIGHT_BASE, min: 4.5, scene: '主区正文（亮壁纸）' },
  { fgVar: '--dsw-alias-label-secondary', bgVar: '--dsw-alias-bg-base', base: LIGHT_BASE, min: 4.5, scene: '主区说明字（亮壁纸）' },
  { fgVar: '--dsw-alias-label-tertiary', bgVar: '--dsw-alias-bg-base', base: LIGHT_BASE, min: 4.5, scene: '主区次级字（亮壁纸）' },
  { fgVar: '--dsw-alias-label-caption', bgVar: '--dsw-alias-bg-base', base: LIGHT_BASE, min: 4.5, scene: '主区快捷键 / 占位（亮壁纸）' },
  { fgVar: '--dsw-alias-label-primary', bgVar: '--remielle-surface-side', base: LIGHT_BASE, min: 4.5, scene: '右栏 / 聊天板正文（亮壁纸）' },
  { fgVar: '--dsw-alias-label-secondary', bgVar: '--remielle-surface-side', base: LIGHT_BASE, min: 4.5, scene: '右栏 / 聊天板说明字（亮壁纸）' },
  { fgVar: '--dsw-alias-label-tertiary', bgVar: '--remielle-surface-side', base: LIGHT_BASE, min: 4.5, scene: '右栏 / 聊天板次级字（亮壁纸）' },
  { fgVar: '--dsw-alias-label-caption', bgVar: '--remielle-surface-side', base: LIGHT_BASE, min: 4.5, scene: '右栏 / 聊天板快捷键（亮壁纸）' },
  { fgVar: '--dsw-alias-label-primary', bgVar: '--remielle-surface-overlay', base: LIGHT_BASE, min: 4.5, scene: '设置 / 菜单 / 抽屉正文（亮壁纸）' },
  { fgVar: '--dsw-alias-label-tertiary', bgVar: '--remielle-surface-overlay', base: LIGHT_BASE, min: 4.5, scene: '设置 / 菜单 / 抽屉次级字（亮壁纸）' },
  { fgVar: '--dsw-alias-label-caption', bgVar: '--remielle-surface-overlay', base: LIGHT_BASE, min: 4.5, scene: '设置快捷键 / 占位（亮壁纸）' },
  { fgVar: '--remielle-input-color', bgVar: '--dsw-specific-input-major', base: LIGHT_BASE, min: 4.5, scene: '输入区红字（亮壁纸）' },
  { fgVar: '--dsw-alias-label-caption', bgVar: '--dsw-specific-input-major', base: LIGHT_BASE, min: 4.5, scene: '输入区占位字（亮壁纸）' },
  /* 开关选中态与“浅底深字”是 AGENTS 第 7 条点名的成对关系；面板变深后一起钉住。 */
  { fgVar: '--dsw-alias-label-primary-foreground', bgVar: '--dsw-alias-button-primary-fill', base: LIGHT_BASE, min: 4.5, scene: '主按钮 / 开关上的深色字' },
  { fgVar: '--dsw-alias-label-primary-foreground', bgVar: '--dsw-alias-button-contrast-fill', base: LIGHT_BASE, min: 4.5, scene: '浅色对比填充上的深色字' },
];

/* ── 文本工具 ─────────────────────────────────────────────────────────────── */

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** 取某个选择器后面那一对花括号里的内容；找不到返回 null。 */
function blockAfter(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${escaped}\\s*\\{`, 'm');
  const m = re.exec(css);
  if (!m) return null;
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  while (depth > 0 && i < css.length) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') depth -= 1;
    i += 1;
  }
  return css.slice(start, i - 1);
}

/** 把块里的自定义属性声明收成 Map。后出现的同名声明覆盖前面的（与 CSS 一致）。 */
function parseDecls(block) {
  const map = new Map();
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    map.set(m[1], m[2].trim());
  }
  return map;
}

const count = (text, ch) => text.split(ch).length - 1;

/* ── 值解析：var() 链 → calc() → 颜色 ────────────────────────────────────── */

/** 四则运算求值。只支持数字与 + - * / ( )，不 eval 任何代码。 */
function evalCalc(expr) {
  const s = expr.replace(/\s+/g, '');
  let i = 0;
  const peek = () => s[i];
  const factor = () => {
    if (peek() === '(') {
      i += 1;
      const v = expr_();
      if (s[i] !== ')') throw new Error(`calc 括号不配平：${expr}`);
      i += 1;
      return v;
    }
    if (peek() === '-' || peek() === '+') {
      const op = s[i];
      i += 1;
      const v = factor();
      return op === '-' ? -v : v;
    }
    const m = /^(?:\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) throw new Error(`calc 无法解析：${expr}`);
    i += m[0].length;
    return Number(m[0]);
  };
  const term = () => {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const op = s[i];
      i += 1;
      const r = factor();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const expr_ = () => {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = s[i];
      i += 1;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const value = expr_();
  if (i !== s.length) throw new Error(`calc 有多余内容：${expr}`);
  return value;
}

function parseColor(input) {
  const s = String(input).trim().toLowerCase();
  if (s === 'transparent') return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    const h = m[1];
    const hex = (pair) => parseInt(pair, 16);
    if (h.length === 3) return [hex(h[0] + h[0]), hex(h[1] + h[1]), hex(h[2] + h[2]), 1];
    if (h.length === 4) return [hex(h[0] + h[0]), hex(h[1] + h[1]), hex(h[2] + h[2]), hex(h[3] + h[3]) / 255];
    if (h.length === 6) return [hex(h.slice(0, 2)), hex(h.slice(2, 4)), hex(h.slice(4, 6)), 1];
    if (h.length === 8) return [hex(h.slice(0, 2)), hex(h.slice(2, 4)), hex(h.slice(4, 6)), hex(h.slice(6, 8)) / 255];
    return null;
  }
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (!m) return null;
  const body = m[1].trim();
  const channel = (text) => (text.endsWith('%') ? (parseFloat(text) * 255) / 100 : parseFloat(text));
  const alpha = (text) => (text === undefined ? 1 : text.endsWith('%') ? parseFloat(text) / 100 : parseFloat(text));
  if (body.includes('/')) {
    const [chans, a] = body.split('/').map((x) => x.trim());
    const parts = chans.split(/\s+/).filter(Boolean);
    if (parts.length !== 3) return null;
    return [channel(parts[0]), channel(parts[1]), channel(parts[2]), alpha(a)];
  }
  const parts = body.split(',').map((x) => x.trim());
  if (parts.length < 3) return null;
  return [channel(parts[0]), channel(parts[1]), channel(parts[2]), alpha(parts[3])];
}

/** class Env：主题声明 + 兜底表；负责 var() 链与 calc() 的替换。 */
function makeResolver(entries) {
  const env = new Map(entries);
  const resolveVar = (name, seen) => {
    if (seen.includes(name)) throw new Error(`变量循环引用：${[...seen, name].join(' → ')}`);
    const value = env.get(name);
    if (value === undefined) {
      throw new Error(`找不到 ${name}：既不在 theme.css 里，也不在脚本的兜底表里`);
    }
    return resolveValue(value, [...seen, name]);
  };
  function resolveValue(value, seen) {
    let out = value;
    let guard = 0;
    while (out.includes('var(')) {
      guard += 1;
      if (guard > 50) throw new Error(`var() 链过深：${value}`);
      out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/, (whole, name, fallback) => {
        if (env.has(name)) return resolveVar(name, seen);
        if (fallback !== undefined) return resolveValue(fallback.trim(), seen);
        throw new Error(`找不到 ${name}，且没有 fallback`);
      });
    }
    while (out.includes('calc(')) {
      out = out.replace(/calc\(([^()]*)\)/, (whole, inner) => String(evalCalc(inner)));
    }
    return out.trim();
  }
  return {
    resolve: (name) => resolveVar(name, []),
  };
}

const channel = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const over = (fg, bg) => {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const rgbText = ([r, g, b, a]) =>
  a === 1
    ? `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
    : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(a.toFixed(2))})`;

/* ── 跑检查 ───────────────────────────────────────────────────────────────── */

const failures = [];
const fail = (message) => failures.push(message);

let css;
try {
  css = readFileSync(themePath, 'utf8');
} catch {
  console.error(`✗ 读不到 ${themePath}`);
  process.exit(1);
}

console.log('配色护栏 · styles/theme.css');
console.log(`兜底表：DSH 0.2.2-rc.5 暗色默认值（升级 DSH 后复核脚本顶部那张表）`);
console.log('');

/* 1. 结构 */
const plain = stripComments(css);
if (count(plain, '{') !== count(plain, '}')) {
  fail(`花括号不配平：{ ${count(plain, '{')} 个 / } ${count(plain, '}')} 个`);
}

const scoped = blockAfter(plain, ATTR);
const scopedBody = blockAfter(plain, `${ATTR} body`);
if (scoped === null || scopedBody === null) {
  fail(`找不到 token 块（${ATTR} 或 ${ATTR} body），生成脚本变了？`);
}

const themeTokens = new Map([...(scoped ? parseDecls(scoped) : []), ...(scopedBody ? parseDecls(scopedBody) : [])]);

if (scoped !== null && scopedBody !== null) {
  const a = parseDecls(scoped);
  const b = parseDecls(scopedBody);
  const diff = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
  if (diff.length) fail(`两处 token 块不一致（自定义属性按最近祖先生效，不一致会半边生效）：${diff.slice(0, 5).join(', ')}`);
}

/* 必须扫整份文件，不能只扫两处 token 块：把声明塞进
   `html[data-remielle-dan] body[data-ds-dark-theme]` 这类规则里，同样会压黑整页，
   而块级扫描看不见它。（2026-12-10 由 scripts/test-contrast-guard.mjs 抓到。） */
const neutralDeclarations = [...plain.matchAll(NEUTRAL_STATIC_DECL)].map((m) => m[1]);
const neutralNames = [...new Set(neutralDeclarations)];
if (neutralDeclarations.length) {
  const head = neutralNames.slice(0, 6).join(', ');
  fail(
    `发现 ${neutralDeclarations.length} 条中性静态色声明（${neutralNames.length} 个变量）：${head}${neutralNames.length > 6 ? ' …' : ''}\n` +
      `    静态色阶表达绝对明暗（00 最亮 ↔ 1000 最暗），DSH 的别名层直接引用它。\n` +
      `    主题要的颜色请写在别名层（--dsw-alias-*），不要重映射这一层。`,
  );
}

const missing = REQUIRED_ALIASES.filter((name) => !themeTokens.has(name));
if (missing.length) {
  fail(`缺少 ${missing.length} 条必需的别名覆盖：${missing.join(', ')}`);
}

const missingSurfaces = REQUIRED_SURFACES.filter((name) => !themeTokens.has(name));
if (missingSurfaces.length) {
  fail(`缺少 ${missingSurfaces.length} 条共享可读底：${missingSurfaces.join(', ')}`);
}

const badAlphaSurfaces = [];
const declaredAlphaVars = [];
for (const spec of SURFACE_ALPHAS) {
  const value = themeTokens.get(spec.surface);
  if (value !== undefined) {
    const normalized = value.replace(/\s+/g, '');
    if (!normalized.includes(`var(${spec.alpha},${spec.fallback})`)) {
      badAlphaSurfaces.push(`${spec.surface} 应为 var(${spec.alpha}, ${spec.fallback})，实际 ${value}`);
    }
  }
  if (themeTokens.has(spec.alpha)) declaredAlphaVars.push(spec.alpha);
}
if (badAlphaSurfaces.length) {
  fail(
    `四档共享可读底的 alpha 回退不成立（${badAlphaSurfaces.length} 条）：\n    ${badAlphaSurfaces.join('\n    ')}`,
  );
}
if (declaredAlphaVars.length) {
  fail(
    `token 块里声明了运行时覆盖变量：${declaredAlphaVars.join(', ')}\n` +
      `    它们必须只出现在 var() 的回退里；声明进 token 块后，body 那份会盖掉 ` +
      `写在 html 内联样式上的覆盖，菜单与弹窗就读不到滑块值。`,
  );
}

console.log(
  `结构：中性静态声明 ${neutralDeclarations.length} 条（要求 0）；必需别名缺 ${missing.length} 条（要求 0）；` +
    `共享可读底缺 ${missingSurfaces.length} 条（要求 0）；` +
    `可调 alpha 回退坏 ${badAlphaSurfaces.length} 条（要求 0）、误声明 ${declaredAlphaVars.length} 条（要求 0）`,
);
console.log('');

/* 2. 对比度 */
const resolver = makeResolver([...Object.entries(DSH_DEFAULTS), ...themeTokens]);

const rows = [];
for (const pair of PAIRS) {
  const fgName = pair.fgVar ?? `--dsw-alias-${pair.fg}`;
  const bgName = pair.bgVar ?? `--dsw-alias-${pair.bg}`;
  const baseName = pair.base ?? BASE;
  try {
    const fg = parseColor(resolver.resolve(fgName));
    const bg = parseColor(resolver.resolve(bgName));
    const baseColor = parseColor(baseName);
    if (!fg) throw new Error(`${fgName} 解析不出颜色：${resolver.resolve(fgName)}（可能是 color-mix 或新语法）`);
    if (!bg) throw new Error(`${bgName} 解析不出颜色：${resolver.resolve(bgName)}（可能是 color-mix 或新语法）`);
    if (!baseColor) throw new Error(`底色 ${baseName} 解析不出颜色`);
    const bgEff = over(bg, baseColor);
    const fgEff = over(fg, bgEff);
    const value = ratio(fgEff, bgEff);
    const pass = value >= pair.min;
    rows.push({
      scene: pair.scene,
      tokens: `${fgName.replace(/^--/, '')} / ${bgName.replace(/^--/, '')}`,
      colors: `${rgbText(fgEff)} on ${rgbText(bgEff)}（底 ${baseName}）`,
      value,
      min: pair.min,
      pass,
    });
    if (!pass) fail(`${pair.scene}：${fgName} / ${bgName} = ${value.toFixed(2)}:1，低于 ${pair.min}:1`);
  } catch (error) {
    rows.push({
      scene: pair.scene,
      tokens: `${fgName.replace(/^--/, '')} / ${bgName.replace(/^--/, '')}`,
      colors: `—（${error.message}）`,
      value: null,
      min: pair.min,
      pass: false,
    });
    fail(`${pair.scene}：${error.message}`);
  }
}

const width = Math.max(...rows.map((row) => row.tokens.length)) + 2;
for (const row of rows) {
  const mark = row.pass ? 'PASS' : 'FAIL';
  const value = row.value === null ? '  —  ' : `${row.value.toFixed(2)}:1`;
  console.log(
    `  ${row.pass ? '✓' : '✗'} ${row.tokens.padEnd(width)}${value.padStart(8)}  ≥ ${String(row.min).padEnd(4)} ${mark}  ${row.scene}`,
  );
  console.log(`    ${' '.repeat(width)}${row.colors}`);
}
console.log('');

if (failures.length) {
  console.log(`✗ ${failures.length} 项失败`);
  for (const message of failures) console.log(`  - ${message}`);
  process.exit(1);
}

console.log(`✓ 全部通过（${PAIRS.length} 组对比度 + 结构）`);
