#!/usr/bin/env node
/* ============================================================
   属性测试：package.json 的 engines.dsh 必须接受目标 DSH 运行时窗口。

   背景：旧声明 >=0.2.2-rc.5 <0.3.0 会被 DSH 0.4.0-rc.1 的兼容性检查拒绝，
   表现为宿主直接跳过整个 bundle。版本声明不是普通文案，改错会让插件完全
   不加载，所以这里用生成式版本集合把修复固化成不变式。

   口径与 DSH 0.4.0-rc.1 的 dsh-app-boot/src/plugin-compatibility.ts 一致：
     semver.satisfies(runtimeVersion, engines.dsh, { includePrerelease: true })
   目标支持窗口：
     >= 0.4.0-rc.1 且 < 0.5.0-0
   即接受 0.4.0-rc.1、后续 0.4.x 预发布与 0.4.x 正式版，拒绝 0.4.0-rc.1
   之前的版本、0.5.x 预发布和 0.5.x 正式版。

   仓库没有语义化版本依赖，这里用最小实现覆盖本文件生成的版本与常见范围
   写法（^、~、比较符、空格 AND、|| OR），不引入新依赖。

   用法：node scripts/test-dsh-compat.mjs [package.json 路径]
   退出码 0 = 全部成立；非 0 = 存在反例。
   ============================================================ */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const manifestPath = resolve(process.argv[2] ?? join(here, '..', 'package.json'));

/** 目标窗口下界与上界（含 prerelease 语义时上界用 -0 排掉 0.5.0 的预发布）。 */
const LOWER = '0.4.0-rc.1';
const UPPER = '0.5.0-0';

function parseVersion(input) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(input).trim());
  if (m === null) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    pre: m[4] ? m[4].split('.') : [],
  };
}

function comparePrerelease(a, b) {
  if (a.length === 0 || b.length === 0) {
    if (a.length === 0 && b.length === 0) return 0;
    return a.length === 0 ? 1 : -1;
  }
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    if (i >= a.length) return -1;
    if (i >= b.length) return 1;
    const x = a[i];
    const y = b[i];
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) {
      const diff = Number(x) - Number(y);
      if (diff !== 0) return diff < 0 ? -1 : 1;
    } else if (xn !== yn) {
      return xn ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

function compareVersion(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    const diff = a[key] - b[key];
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return comparePrerelease(a.pre, b.pre);
}

function upperForCaret(v) {
  if (v.major > 0) return { major: v.major + 1, minor: 0, patch: 0, pre: ['0'] };
  if (v.minor > 0) return { major: 0, minor: v.minor + 1, patch: 0, pre: ['0'] };
  return { major: 0, minor: 0, patch: v.patch + 1, pre: ['0'] };
}

function upperForTilde(v) {
  return { major: v.major, minor: v.minor + 1, patch: 0, pre: ['0'] };
}

function parseComparatorSet(set) {
  const normalized = set.trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1');
  if (normalized === '' || normalized === '*' || normalized === 'x') return [];
  const comparators = [];
  for (const token of normalized.split(/\s+/)) {
    if (token === '*' || token === 'x') continue;
    if (token.startsWith('^') || token.startsWith('~')) {
      const base = parseVersion(token.slice(1));
      if (base === null) return null;
      comparators.push({ op: '>=', version: base });
      comparators.push({
        op: '<',
        version: token.startsWith('^') ? upperForCaret(base) : upperForTilde(base),
      });
      continue;
    }
    const m = /^(>=|<=|>|<|=)?(.+)$/.exec(token);
    const version = m === null ? null : parseVersion(m[2]);
    if (version === null) return null;
    comparators.push({ op: m[1] ?? '=', version });
  }
  return comparators;
}

function satisfies(version, range) {
  if (typeof range !== 'string' || range.trim() === '') return false;
  const v = parseVersion(version);
  if (v === null) throw new Error(`测试版本不是合法 semver：${version}`);
  const branches = range.split('||');
  let valid = true;
  for (const branch of branches) {
    const comparators = parseComparatorSet(branch);
    if (comparators === null) {
      valid = false;
      break;
    }
    const matched = comparators.every(({ op, version: target }) => {
      const cmp = compareVersion(v, target);
      if (op === '>=') return cmp >= 0;
      if (op === '<=') return cmp <= 0;
      if (op === '>') return cmp > 0;
      if (op === '<') return cmp < 0;
      return cmp === 0;
    });
    if (matched) return true;
  }
  if (!valid) throw new Error(`无法解析 engines.dsh：${range}`);
  return false;
}

function generatedVersions() {
  const versions = new Set([
    '0.2.2-rc.5',
    '0.3.0',
    '0.3.99',
    '0.4.0-alpha.1',
    '0.4.0-beta.9',
    '0.4.0-rc.1',
    '0.4.0-rc.2',
    '0.4.0-rc.10',
    '0.4.0',
    '0.4.1-rc.1',
    '0.4.1',
    '0.4.99',
    '0.5.0-0',
    '0.5.0-rc.1',
    '0.5.0',
  ]);
  const prereleases = ['', '-0', '-alpha', '-alpha.1', '-beta.2', '-rc.1', '-rc.2', '-rc.10'];
  for (let major = 0; major <= 1; major += 1) {
    for (let minor = 0; minor <= 6; minor += 1) {
      for (let patch = 0; patch <= 3; patch += 1) {
        for (const suffix of prereleases) versions.add(`${major}.${minor}.${patch}${suffix}`);
      }
    }
  }
  return [...versions];
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (error) {
  console.error(`✗ 读不到或解析不了清单：${manifestPath}\n  ${error.message}`);
  process.exit(1);
}

const range = manifest?.engines?.dsh;
if (typeof range !== 'string' || range.trim() === '') {
  console.error(`✗ ${manifestPath} 缺少合法的 engines.dsh 字符串`);
  process.exit(1);
}

if (manifest.name !== 'dsh-remielle-dan') {
  console.error(`✗ 插件身份被改动：期望 dsh-remielle-dan，实际 ${JSON.stringify(manifest.name)}`);
  process.exit(1);
}

const lower = parseVersion(LOWER);
const upper = parseVersion(UPPER);
const versions = generatedVersions();
const failures = [];

for (const version of versions) {
  const actual = satisfies(version, range);
  const expected = compareVersion(parseVersion(version), lower) >= 0
    && compareVersion(parseVersion(version), upper) < 0;
  if (actual !== expected) {
    failures.push({ version, actual, expected });
  }
}

if (failures.length > 0) {
  console.error(`✗ engines.dsh = ${JSON.stringify(range)} 不满足支持窗口 >=${LOWER} <${UPPER}`);
  for (const item of failures.slice(0, 12)) {
    console.error(`  ${item.version}: 实际 ${item.actual}，期望 ${item.expected}`);
  }
  if (failures.length > 12) console.error(`  … 其余 ${failures.length - 12} 个反例省略`);
  process.exit(1);
}

console.log(`✓ DSH 兼容窗口属性成立：engines.dsh = ${range}`);
console.log(`  ${versions.length} 个生成运行时版本：接受 >=${LOWER} 且 <${UPPER}，拒绝窗口外版本`);
