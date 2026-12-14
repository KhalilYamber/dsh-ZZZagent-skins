// 浏览器半边冒烟：假 DOM + 假 React，验「换图 → 关主题 → 开回来」这条链。
// 0.3.5 起另覆盖「底色不透明度」：四组独立、0/100、键盘可用的原生 range、
// 设置分区重新渲染、按组存储、无效值独立回退、存储不可用时的本次会话调节、
// 恢复默认、第二根滑块下的气泡随动说明，以及关主题/卸载时清掉写在 <html>
// 上的 alpha 覆盖。
// 重点不是渲染好不好看，是状态在 attach/detach 之间有没有丢。
//
// 用法：node scripts/smoke-client-wallpaper.mjs
// 退出码 0 = 全过。
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = join(here, '..');

let pass = 0;
let fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass += 1; console.log(`  ok   ${name}`); }
  else { fail += 1; console.log(`  FAIL ${name}${extra === undefined ? '' : ` :: ${extra}`}`); }
};

// ── 假 DOM ─────────────────────────────────────────────────────────────────
class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.id = '';
    this.attrs = {};
    this._children = [];
    this.parent = null;
    this.isConnected = true;
    const props = {};
    this.style = {
      props,
      setProperty(k, v) { props[k] = String(v); },
      removeProperty(k) { delete props[k]; },
      getPropertyValue(k) { return props[k] === undefined ? '' : props[k]; },
    };
    this.listeners = {};
  }
  get children() { return this._children; }
  set children(v) { this._children = v; }
  get firstElementChild() { return this._children[0] || null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }
  appendChild(c) { c.parent = this; this._children.push(c); return c; }
  remove() {
    if (this.parent !== null) {
      this.parent.children = this.parent.children.filter((x) => x !== this);
      this.parent = null;
    }
    this.isConnected = false;
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((x) => x !== fn);
  }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { width: 0, height: 0 }; }
}

const makeDocument = () => {
  const head = new El('head');
  const body = new El('body');
  const html = new El('html');
  return {
    html,
    head,
    body,
    document: {
      documentElement: html,
      head,
      body,
      createElement: (t) => new El(t),
      querySelector: () => null,
      querySelectorAll: () => [],
    },
  };
};

// 每次装载都换一套 window/document，模拟「刷新 / 重开客户端」。
// storage 的 Map 由调用方持有，重开后仍在，这才叫持久化。
const makeWindow = (store) => {
  const listeners = {};
  return {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener: (type, fn) => {
      listeners[type] = (listeners[type] || []).filter((x) => x !== fn);
    },
    listeners,
    innerWidth: 1200,
    innerHeight: 800,
    __ModuleLoader__: null,
  };
};

const dispatchStorage = (win, ev) => {
  for (const fn of (win.listeners.storage || []).slice()) fn(ev);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── 假 React：只为把组件跑出来，不追求真实调度 ──────────────────────────────
const render = { slots: [], i: 0, seen: new Set() };
const cleanups = [];
const React = {
  createElement(type, props, ...children) {
    return { type, props: props || {}, children: children.flat(Infinity) };
  },
  useState(initial) {
    const idx = render.i++;
    if (!(idx in render.slots)) render.slots[idx] = typeof initial === 'function' ? initial() : initial;
    const setter = (v) => {
      render.slots[idx] = typeof v === 'function' ? v(render.slots[idx]) : v;
    };
    return [render.slots[idx], setter];
  },
  useEffect(fn) {
    const idx = render.i++;
    if (!render.seen.has(idx)) {
      render.seen.add(idx);
      const c = fn();
      if (typeof c === 'function') cleanups.push(c);
    }
  },
};

// ── 假 fetch ───────────────────────────────────────────────────────────────
const wallpaperMeta = {
  custom: true,
  src: '/remielle-dan/art.jpg?v=1700000000000',
  name: '我的壁纸.jpg',
  bytes: 780000,
  width: 2560,
  height: 1440,
  updatedAt: 1700000000000,
  dir: 'D:\\DSH\\home\\remielle-dan',
};
const fetchCalls = [];
globalThis.fetch = async (url, opts) => {
  fetchCalls.push({ url: String(url), method: (opts && opts.method) || 'GET' });
  return { ok: true, status: 200, json: async () => wallpaperMeta };
};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });

// ── 装载 client.js ─────────────────────────────────────────────────────────
const CLIENT_URL = pathToFileURL(join(REPO, 'client.js')).href;
let loadSeq = 0;

const loadClient = async (store) => {
  const doc = makeDocument();
  const win = makeWindow(store);
  globalThis.window = win;
  globalThis.document = doc.document;
  let captured = null;
  win.__ModuleLoader__ = {
    load({ factory }) {
      captured = factory((name) => {
        if (name === 'react') return React;
        throw new Error(`unexpected require(${name})`);
      });
    },
  };
  // 带时间戳与序号的查询串，避免同一进程里二次装载命中模块缓存。
  await import(`${CLIENT_URL}?t=${Date.now()}-${loadSeq++}`);
  return { ...doc, win, captured };
};

const applyClient = (captured) => {
  const disposers = [];
  let registeredSlot = null;
  const ctx = {
    slots: {
      inject: (key, fn) => fn(),
      register: (spec, comp) => {
        registeredSlot = { spec, comp };
        return () => {};
      },
    },
    effect: (fn) => {
      const d = fn();
      if (typeof d === 'function') disposers.push(d);
    },
  };
  captured.apply(ctx);
  return { disposers, getSlot: () => registeredSlot };
};

// ── 断言小工具 ─────────────────────────────────────────────────────────────
const findBg = (body) => body.children.find((c) => c.id === 'remielle-dan-bg') || null;
const bgVar = (body) => {
  const bg = findBg(body);
  return bg === null ? undefined : bg.style.props['--remielle-bg-image'];
};
const findNode = (node, pred) => {
  if (node === null || typeof node !== 'object') return null;
  if (node.props && pred(node)) return node;
  for (const c of node.children || []) {
    const hit = findNode(c, pred);
    if (hit !== null) return hit;
  }
  return null;
};
const findAll = (node, pred, out = []) => {
  if (node === null || typeof node !== 'object') return out;
  if (node.props && pred(node)) out.push(node);
  for (const c of node.children || []) findAll(c, pred, out);
  return out;
};
const textOf = (node) => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  return (node.children || []).map(textOf).join('');
};

const SURFACE_KEYS = ['main', 'side', 'input', 'overlay'];
const SURFACE_LABELS = {
  main: '主内容区',
  side: '右栏与聊天消息板',
  input: '输入卡',
  overlay: '菜单与弹窗',
};
const SURFACE_DEFAULTS = { main: 86, side: 78, input: 90, overlay: 94 };
const SURFACE_STORE = {
  main: 'remielle-dan:surface-main',
  side: 'remielle-dan:surface-side',
  input: 'remielle-dan:surface-input',
  overlay: 'remielle-dan:surface-overlay',
};
const SURFACE_ALPHA = {
  main: '--remielle-surface-main-alpha',
  side: '--remielle-surface-side-alpha',
  input: '--remielle-surface-input-alpha',
  overlay: '--remielle-surface-overlay-alpha',
};
const alphaOf = (html, key) => html.style.props[SURFACE_ALPHA[key]];
const alphaDefaults = (key) => String(SURFACE_DEFAULTS[key] / 100);
const rangeOf = (tree, key) => findNode(
  tree,
  (n) => n.props && n.props.id === `remielle-surface-${key}`,
);
const pctMap = (tree) => {
  const nodes = findAll(
    tree,
    (n) => n.props && n.props.className === 'remielle-set-pct',
  );
  return Object.fromEntries(SURFACE_KEYS.map((key, i) => [key, textOf(nodes[i])]));
};

// 重新渲染一次分区：挂钩子顺序从头取槽位，已经跑过的 effect 不重复执行。
// 这等价于「关掉设置页再打开」——state 还在，但 DOM 重新画一遍。
const renderSection = (slot) => {
  render.i = 0;
  return slot.comp();
};

const store = new Map();

try {
  // ═══ A. 首次启动：默认值 ═══════════════════════════════════════════════
  let run = await loadClient(store);
  check('client.js 装载出模块', run.captured !== null && typeof run.captured.apply === 'function');
  let state = applyClient(run.captured);
  const firstSlot = state.getSlot();
  check('设置分区注册了', firstSlot !== null && firstSlot.spec.id === 'remielle-dan');

  check('html 打上 data-remielle-dan', run.html.attrs['data-remielle-dan'] === 'on', JSON.stringify(run.html.attrs));
  check('背景层建出来了', findBg(run.body) !== null);
  check('样式表 link 已插入', run.head.children.some((c) => c.tagName === 'LINK' && String(c.href || '').includes('theme.css')));
  check('BASE_CSS 的 style 已插入', run.head.children.some((c) => c.tagName === 'STYLE'));
  check(
    '启动时四档默认 alpha 已写到 html',
    SURFACE_KEYS.every((key) => alphaOf(run.html, key) === alphaDefaults(key)),
    SURFACE_KEYS.map((key) => `${key}=${alphaOf(run.html, key)}`).join(', '),
  );
  check(
    '默认值不写存储',
    SURFACE_KEYS.every((key) => !store.has(SURFACE_STORE[key])),
    SURFACE_KEYS.map((key) => `${key}=${store.get(SURFACE_STORE[key])}`).join(', '),
  );

  // ═══ B. 渲染设置分区：四行滑块与当前百分比 ═══════════════════════════
  let tree = renderSection(firstSlot);
  const pendingPreview = findNode(tree, (n) => n.props.className === 'remielle-set-surface-preview');
  check('当前壁纸加载前使用默认图预览',
    pendingPreview?.props.style['--remielle-set-preview-image'] === 'url("/remielle-dan/art.jpg")');
  await sleep(30);
  tree = renderSection(firstSlot);

  check('渲染后背景层用上用户图（带版本戳）', bgVar(run.body) === 'url("/remielle-dan/art.jpg?v=1700000000000")', bgVar(run.body));
  check('确实问过宿主 wallpaper', fetchCalls.some((c) => c.url === '/remielle-dan/wallpaper'));
  check('壁纸行渲染出来了', findNode(tree, (n) => n.children && n.children.includes('壁纸')) !== null);
  check(
    '当前值卡只显示输入文字颜色，不再有用户气泡透明度只读行',
    textOf(tree).includes('输入文字颜色') && !textOf(tree).includes('用户气泡透明度'),
  );
  check('当前值卡不再有「消息板底」只读行', !textOf(tree).includes('消息板底'));

  const previews = findAll(tree, (n) => n.props.className === 'remielle-set-surface-preview');
  check(
    '每组预览都使用当前壁纸和对应的实时底色变量',
    previews.length === SURFACE_KEYS.length && SURFACE_KEYS.every((key, index) => {
      const { style } = previews[index].props;
      return style['--remielle-set-preview-image'] === bgVar(run.body)
        && style['--remielle-set-preview-surface'] === `var(--remielle-surface-${key})`;
    }),
  );

  const cards = tree.children.filter((c) => c.props && c.props.className === 'remielle-set-card');
  const cardTexts = cards.map(textOf);
  const wallIndex = cardTexts.findIndex((text) => text.includes('壁纸'));
  const surfaceIndex = cardTexts.findIndex((text) => text.includes('底色不透明度'));
  check(
    '底色不透明度卡紧跟在壁纸卡下面',
    wallIndex >= 0 && surfaceIndex === wallIndex + 1,
    `wall=${wallIndex}, surface=${surfaceIndex}`,
  );

  const sliderRows = findAll(
    tree,
    (n) => n.props && n.props.className === 'remielle-set-row remielle-set-row-slider',
  );
  const sideRow = sliderRows[SURFACE_KEYS.indexOf('side')];
  const followNotes = findAll(
    tree,
    (n) => n.props && n.props.className === 'remielle-set-v'
      && textOf(n) === '用户气泡随聊天消息板调节',
  );
  check(
    '第二根滑块下说明用户气泡随聊天消息板调节（仅此一处）',
    sliderRows.length === SURFACE_KEYS.length
      && sideRow !== undefined
      && textOf(sideRow).includes(SURFACE_LABELS.side)
      && followNotes.length === 1
      && sideRow === findNode(
        tree,
        (n) => n.props && n.props.className === 'remielle-set-row remielle-set-row-slider'
          && findAll(n, (c) => c === followNotes[0]).length > 0,
      ),
    sliderRows.map(textOf).join(' | '),
  );

  for (const key of SURFACE_KEYS) {
    const range = rangeOf(tree, key);
    check(
      `${SURFACE_LABELS[key]}是原生 range（0–100，步进 1）`,
      range !== null
        && range.props.type === 'range'
        && range.props.min === 0
        && range.props.max === 100
        && range.props.step === 1
        && range.props.disabled !== true
        && range.props.tabIndex !== -1,
      range === null ? 'missing' : JSON.stringify(range.props),
    );
    check(
      `${SURFACE_LABELS[key]}默认 ${SURFACE_DEFAULTS[key]}%`,
      range !== null
        && range.props.value === SURFACE_DEFAULTS[key]
        && pctMap(tree)[key] === `${SURFACE_DEFAULTS[key]}%`,
      range === null ? 'missing' : `${range.props.value} / ${pctMap(tree)[key]}`,
    );
    check(
      `${SURFACE_LABELS[key]}有可读标签`,
      range !== null && String(range.props['aria-label'] || '').includes(SURFACE_LABELS[key]),
      range === null ? 'missing' : range.props['aria-label'],
    );
  }

  // 渲染树里用到的每个 .remielle-set* 类，settings.css 里都要有对应规则。
  const settingsCss = readFileSync(join(REPO, 'zzz-remielle-dan', 'settings.css'), 'utf8');
  const used = new Set();
  (function walk(node) {
    if (node === null || typeof node !== 'object') return;
    if (node.props && typeof node.props.className === 'string') {
      for (const token of node.props.className.split(/\s+/)) {
        if (token.startsWith('remielle-set')) used.add(token);
      }
    }
    for (const child of node.children || []) walk(child);
  })(tree);
  const missing = [...used].filter((token) => !settingsCss.includes(`.${token}`));
  check(
    `渲染用到的 ${used.size} 个分区类在 settings.css 里都有规则`,
    missing.length === 0,
    missing.join(', '),
  );

  // ═══ C. 实时调节：四组独立、0 与 100 ═══════════════════════════════════
  rangeOf(tree, 'main').props.onChange({ target: { value: '0' } });
  check('主内容区可到 0%', alphaOf(run.html, 'main') === '0', alphaOf(run.html, 'main'));
  check('主内容区 0% 只写自己的键', store.get(SURFACE_STORE.main) === '0' && !store.has(SURFACE_STORE.side));
  check(
    '主内容区 0% 不碰另外三组',
    alphaOf(run.html, 'side') === alphaDefaults('side')
      && alphaOf(run.html, 'input') === alphaDefaults('input')
      && alphaOf(run.html, 'overlay') === alphaDefaults('overlay'),
  );

  tree = renderSection(firstSlot);
  check(
    '重新打开设置后主内容区仍显示 0%',
    rangeOf(tree, 'main').props.value === 0 && pctMap(tree).main === '0%',
    `${rangeOf(tree, 'main').props.value} / ${pctMap(tree).main}`,
  );

  rangeOf(tree, 'side').props.onChange({ target: { value: '100' } });
  check('右栏与聊天消息板可到 100%', alphaOf(run.html, 'side') === '1', alphaOf(run.html, 'side'));
  check(
    '100% 写入 side 自己的键，主内容区仍是 0',
    store.get(SURFACE_STORE.side) === '100' && store.get(SURFACE_STORE.main) === '0',
  );

  tree = renderSection(firstSlot);
  check(
    '重新打开设置后 side 显示 100%',
    rangeOf(tree, 'side').props.value === 100 && pctMap(tree).side === '100%',
    `${rangeOf(tree, 'side').props.value} / ${pctMap(tree).side}`,
  );

  // ═══ D. 跨窗口 storage：按组同步，无效值按组回退 ═════════════════════
  store.set(SURFACE_STORE.side, '64');
  dispatchStorage(run.win, { key: SURFACE_STORE.side, newValue: '64' });
  check('另一个窗口改 side，这里收到 64%', alphaOf(run.html, 'side') === '0.64', alphaOf(run.html, 'side'));
  check('同步 side 不碰 main', alphaOf(run.html, 'main') === '0', alphaOf(run.html, 'main'));

  tree = renderSection(firstSlot);
  check('storage 同步后 side 滑块显示 64%', rangeOf(tree, 'side').props.value === 64 && pctMap(tree).side === '64%');

  store.set(SURFACE_STORE.side, 'abc');
  dispatchStorage(run.win, { key: SURFACE_STORE.side, newValue: 'abc' });
  check('无效的 side 存储值独立回退 78%', alphaOf(run.html, 'side') === '0.78', alphaOf(run.html, 'side'));
  check('side 回退不影响 main 的 0%', alphaOf(run.html, 'main') === '0', alphaOf(run.html, 'main'));
  tree = renderSection(firstSlot);
  check('回退后设置分区显示 78%', rangeOf(tree, 'side').props.value === 78 && pctMap(tree).side === '78%');

  rangeOf(tree, 'side').props.onChange({ target: { value: '100' } });

  // ═══ E. 存储不可用：本次会话仍可调，不伪造存储键 ═════════════════════
  const originalSetItem = run.win.localStorage.setItem;
  run.win.localStorage.setItem = () => { throw new Error('quota'); };
  rangeOf(tree, 'input').props.onChange({ target: { value: '50' } });
  check('存储不可用时输入卡仍能调到 50%', alphaOf(run.html, 'input') === '0.5', alphaOf(run.html, 'input'));
  check('存储不可用时不写 input 键', !store.has(SURFACE_STORE.input));
  run.win.localStorage.setItem = originalSetItem;
  tree = renderSection(firstSlot);
  check('存储不可用的调节保留在本次会话', rangeOf(tree, 'input').props.value === 50 && pctMap(tree).input === '50%');

  // ═══ F. 恢复默认：四项一起回 86/78/90/94，并清掉四组存储 ═════════════
  const resetButton = findNode(
    tree,
    (n) => typeof n.props.onClick === 'function' && textOf(n) === '恢复默认',
  );
  check('找到「恢复默认」按钮', resetButton !== null && resetButton.props.type === 'button');
  resetButton.props.onClick();
  check(
    '恢复默认把四组 alpha 一次写回默认',
    SURFACE_KEYS.every((key) => alphaOf(run.html, key) === alphaDefaults(key)),
    SURFACE_KEYS.map((key) => `${key}=${alphaOf(run.html, key)}`).join(', '),
  );
  check(
    '恢复默认清掉四组存储',
    SURFACE_KEYS.every((key) => !store.has(SURFACE_STORE[key])),
    SURFACE_KEYS.map((key) => `${key}=${store.get(SURFACE_STORE[key])}`).join(', '),
  );
  tree = renderSection(firstSlot);
  check(
    '恢复默认后四行显示 86/78/90/94',
    SURFACE_KEYS.every((key) => rangeOf(tree, key).props.value === SURFACE_DEFAULTS[key]
      && pctMap(tree)[key] === `${SURFACE_DEFAULTS[key]}%`),
  );

  // ═══ G. 主题关闭 / 开启：alpha 覆盖随四件一起摘掉、一起装回 ═════════
  rangeOf(tree, 'main').props.onChange({ target: { value: '0' } });
  rangeOf(tree, 'side').props.onChange({ target: { value: '100' } });
  rangeOf(tree, 'overlay').props.onChange({ target: { value: '50' } });

  const toggle = findNode(tree, (n) => typeof n.props.onClick === 'function' && 'aria-pressed' in n.props);
  check('找得到主题开关按钮', toggle !== null);
  toggle.props.onClick();
  check('关闭后背景层被移除', findBg(run.body) === null);
  check('关闭后 html 属性也撤了', run.html.attrs['data-remielle-dan'] === undefined, JSON.stringify(run.html.attrs));
  check('关闭后主题样式表被摘', !run.head.children.some((c) => c.tagName === 'LINK' && String(c.href || '').includes('theme.css')));
  check('关闭后分区样式表仍在', run.head.children.some((c) => c.tagName === 'LINK' && String(c.href || '').includes('settings.css')));
  check(
    '关闭后四组 alpha 覆盖都清掉',
    SURFACE_KEYS.every((key) => alphaOf(run.html, key) === undefined),
    SURFACE_KEYS.map((key) => `${key}=${alphaOf(run.html, key)}`).join(', '),
  );

  toggle.props.onClick();
  check('重开后背景层重建', findBg(run.body) !== null);
  check('重开后用户图仍在', bgVar(run.body) === 'url("/remielle-dan/art.jpg?v=1700000000000")', bgVar(run.body));
  check(
    '重开后四组 alpha 按已保存值复原',
    alphaOf(run.html, 'main') === '0'
      && alphaOf(run.html, 'side') === '1'
      && alphaOf(run.html, 'input') === alphaDefaults('input')
      && alphaOf(run.html, 'overlay') === '0.5',
    SURFACE_KEYS.map((key) => `${key}=${alphaOf(run.html, key)}`).join(', '),
  );

  // ═══ H. 卸载：dispose 后覆盖不留 ═══════════════════════════════════════
  for (const d of state.disposers) d();
  check('dispose 后背景层没了', findBg(run.body) === null);
  check('dispose 后 html 属性没了', run.html.attrs['data-remielle-dan'] === undefined, JSON.stringify(run.html.attrs));
  check(
    'dispose 后四组 alpha 覆盖没了',
    SURFACE_KEYS.every((key) => alphaOf(run.html, key) === undefined),
    SURFACE_KEYS.map((key) => `${key}=${alphaOf(run.html, key)}`).join(', '),
  );

  // ═══ I. 刷新 / 重开：已保存值恢复，坏值按组独立回退 ═══════════════════
  store.set(SURFACE_STORE.main, '0');
  store.set(SURFACE_STORE.side, '101');
  store.set(SURFACE_STORE.input, '90');
  store.set(SURFACE_STORE.overlay, 'abc');
  render.i = 0;
  render.slots = [];
  render.seen.clear();
  cleanups.length = 0;

  const run2 = await loadClient(store);
  check('重开时 client.js 仍能装载', run2.captured !== null && typeof run2.captured.apply === 'function');
  const state2 = applyClient(run2.captured);
  const secondSlot = state2.getSlot();
  check('重开后 html 属性装回', run2.html.attrs['data-remielle-dan'] === 'on');
  check(
    '重开后应用已保存的 main 0%',
    alphaOf(run2.html, 'main') === '0',
    alphaOf(run2.html, 'main'),
  );
  check(
    '重开后无效 side 独立回退 78%',
    alphaOf(run2.html, 'side') === '0.78',
    alphaOf(run2.html, 'side'),
  );
  check(
    '重开后有效 input 保持 90%',
    alphaOf(run2.html, 'input') === '0.9',
    alphaOf(run2.html, 'input'),
  );
  check(
    '重开后无效 overlay 独立回退 94%',
    alphaOf(run2.html, 'overlay') === '0.94',
    alphaOf(run2.html, 'overlay'),
  );
  check(
    '读取坏值时不回写存储',
    store.get(SURFACE_STORE.side) === '101' && store.get(SURFACE_STORE.overlay) === 'abc',
    `${store.get(SURFACE_STORE.side)} / ${store.get(SURFACE_STORE.overlay)}`,
  );

  let tree2 = renderSection(secondSlot);
  check(
    '重开后四行显示 0/78/90/94',
    rangeOf(tree2, 'main').props.value === 0
      && rangeOf(tree2, 'side').props.value === 78
      && rangeOf(tree2, 'input').props.value === 90
      && rangeOf(tree2, 'overlay').props.value === 94,
    SURFACE_KEYS.map((key) => `${key}=${rangeOf(tree2, key).props.value}`).join(', '),
  );

  rangeOf(tree2, 'overlay').props.onChange({ target: { value: '12' } });
  check(
    '重开后调节 overlay 只写 overlay 键',
    store.get(SURFACE_STORE.overlay) === '12' && store.get(SURFACE_STORE.side) === '101',
    `${store.get(SURFACE_STORE.overlay)} / ${store.get(SURFACE_STORE.side)}`,
  );
  rangeOf(tree2, 'side').props.onChange({ target: { value: '64' } });
  check(
    '重开后调节 side 不覆盖 overlay 的 12',
    store.get(SURFACE_STORE.side) === '64' && store.get(SURFACE_STORE.overlay) === '12',
    `${store.get(SURFACE_STORE.side)} / ${store.get(SURFACE_STORE.overlay)}`,
  );
  tree2 = renderSection(secondSlot);
  check(
    '重开后两组新值都显示正确',
    rangeOf(tree2, 'side').props.value === 64 && rangeOf(tree2, 'overlay').props.value === 12,
    `${rangeOf(tree2, 'side').props.value} / ${rangeOf(tree2, 'overlay').props.value}`,
  );

  for (const d of state2.disposers) d();
  check(
    '重开后的 dispose 也清干净',
    findBg(run2.body) === null
      && run2.html.attrs['data-remielle-dan'] === undefined
      && SURFACE_KEYS.every((key) => alphaOf(run2.html, key) === undefined),
  );
} finally {
  console.log(`\n通过 ${pass}，失败 ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}
