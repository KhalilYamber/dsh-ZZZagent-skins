# AGENTS.md

`dsh-remielle-dan` 是一个**DSH Web 主题插件**：装进 profile、重启、界面就变成它。
它不依赖皮肤中心，也不再是皮肤。

改任何文件前先读 `README.md`（对外说明）与 `ARCHITECTURE.md`（结构与坑）。

## 仓库布局

```
package.json            插件清单。name=包名=client 模块 id；main=host.js；
                        exports 必须带 "./client"；dsh.client.immediately=true
cordis.patch.yml        bundle patch：insert 一行 {id, name}
host.js                 宿主半边。export default { inject:['webServer'], apply(ctx) }
                        六条路由：/remielle-dan/theme.css、/remielle-dan/settings.css（分区样式）、
                        /remielle-dan/art.jpg（当前壁纸）、
                        /remielle-dan/wallpaper（GET/POST/DELETE 换壁纸）、
                        /remielle-dan/disable（POST 经 pluginManager 停用整个插件，0.4.0 起）、
                        /remielle-dan/report（前端自报，写 .client-report.log）
                        换上的壁纸落在 <DSH_HOME>/remielle-dan/，**不写仓库**
client.js               浏览器半边。window.__ModuleLoader__.load({id, factory})，
                        最后 exports.apply / exports.inject / return module.exports。
                        除背景层外，向官方设置页注册 Remielle Dan 分区（0.3.0 起有壁纸组，
                        0.3.5 起有底色不透明度四组滑块，0.4.0 起顶部按钮经宿主停用整个插件）。
                        0.4.0 起不再有浏览器本地外观开关：加载即生效，旧 remielle-dan:enabled 只清不读。
                        **不碰聊天区 DOM**：不插节点、不挂 class、不装观察器（0.1.6 起）
styles/theme.css        ★ 运行时样式，**生成产物**（勿手改）。token 块 + body 规则 + patches 全文
scripts/build-theme-css.mjs   生成 theme.css 的脚本（改完源文件跑它）
scripts/smoke-host-wallpaper.mjs    冒烟：宿主半边（假 webServer + 真 HTTP，40 项）
scripts/smoke-client-wallpaper.mjs  冒烟：浏览器半边（假 DOM + 假 React，82 项）
scripts/check-contrast.mjs          配色护栏：结构（含四档 alpha 回退）+ 25 组对比度（发布前必跑）
scripts/test-contrast-guard.mjs     自测：护栏本身的注入不变式 + 源产物一致性（发布前跑）
zzz-remielle-dan/       源文件与素材（不是可安装皮肤）
  skin.css               token 源（生成 theme.css 用）
  patches.css            DOM 质感源
  settings.css           设置页分区样式；由 host.js 直发，随插件生命周期，停用时由销毁函数摘 link
  assets/                背景图；host.js 直接读这里，别挪

LICENSE / NOTICE        许可与授权溯源
README / AGENTS / ARCHITECTURE / CHANGELOG
```

## 消息区的形状（2026-11-25 定案，0.2.1）

- **一轮 AI 回复没有容器**。它是一排同级行，行间 4 / 12 / 16px 的缝天生透明；
  缝看不见是因为面板有底。所以「一轮一整块」靠**底**，不靠画框。
- 现在的做法：板画在消息流本身 `[data-chat-flow]` 上（即 `ChatView` 的 `.column`，
  `ChatView.tsx:244`）：底 `var(--remielle-surface-side)`（78% 深蓝灰）、1px 青描边、圆角 20、
  内边距 12/14/20。深浅只改 `--remielle-surface-side` 的 alpha。**不加 `backdrop-filter`**：要透明，不要毛玻璃。
  板外用会话根透明展示壁纸；`--dsw-alias-bg-base` 现在是 86% 可读底，不再靠它透壁纸。
- `[data-conversation-region="chat"]`（包住滚动区与输入座位）现在是
  `background-color: transparent`。板画在它上面会把输入卡一起关进去，所以必须留空。
- **一个属性两个落点**：`data-chat-flow` 也出现在 `ChatGroupSeat.tsx:202` 的组内容层
  （同一元素带 `data-step-process-content`）。选择器必须写成
  `[data-chat-flow]:not([data-step-process-content])`，否则每个过程组各长一圈框。
- **不要重复**：逐节点背景 band、`margin: 0` 强压、DOM 包裹 React 节点、
  给每轮画绝对定位的纸。四条都试过，代价写在 `ARCHITECTURE.md` 第八节。
  注意区分：2026-11-27 起过程组有一块半透明圆角底（挂在 `[data-step-process]` 上），
  那是给**真容器**加底，不是拿节点背景去拼一轮的形状，两者不是一回事。
- **用户消息气泡跟随消息板**（2026-12-14）：板内普通气泡与待发送回显继承消息板规则
  派生的 `--remielle-bubble-alpha`（`calc(0.1364 / max(0.1364, 1 - var(--remielle-surface-side-alpha, 0.78)))`，
  合成不透明度 `min(1, B + 0.1364)`；默认 78% → 气泡自身 62%、叠加 91.64%）。
  派生只在 `[data-chat-flow]:not([data-step-process-content])` 一处；过程组固定 62%，
  板外 QueueDock 的 `data-submission-echo` 沿用 html 上的 62% 回退。
- 历史过程：`SNAPSHOT-一轮一纸-20261123.md`（已解决，留作参照）。
- 未单独验收：`/plan` 之后的用户气泡（steering / pending 回显）。

## 壁纸与可读底（2026-12-12，0.3.5）

壁纸**由外壳与留白显式展示**，内容表面各自提供可读底；两者不要再用同一个透明 token
去兼顾。改这张分工表之前先读 `ARCHITECTURE.md` 第十二节。

| 区域 | 底 | 挂在哪 |
|---|---|---|
| 窗口外壳 / 中栏 / 右栏轨道 | 透明 | `patches.css`：`div:has(> [data-shell-bottom])` 与它包含主区/会话/右栏面板的直接子 div |
| 主区共享页面容器 | `--dsw-alias-bg-base`（main 86%） | `[data-global-panel]`（`AppFrame.tsx:61`） |
| 会话根 / 欢迎页留白 | 透明 | `[data-phase]:has([data-conversation-content])` |
| 聊天板 | `--remielle-surface-side`（78%） | `[data-chat-flow]:not([data-step-process-content])` |
| 输入卡 | `--dsw-specific-input-major`（input 90%） | `[data-composer-card]` |
| 右栏停靠 / 开始页 | 在 `[data-sidebar-right-panel]` 上重设 `--dsw-alias-bg-base`（side 78%） | dockkit 的 `.tabHost` / `.emptyTabHost` 自己读它 |
| 右栏浮窗 | `--remielle-surface-overlay`（94%） | `[data-dockkit-float]` |
| 设置 / 模态 / 账号 / 抽屉 | `--remielle-surface-overlay`（94%） | `[data-shortcut-modal="settings"/"platform"/"sidebar"]`、`[role="dialog"][aria-modal="true"]` |
| 菜单 / popover | `--dsw-menu-surface-fill` / `--dsw-specific-menu`（94%） | MenuSurface 的 `.material` 与自绘浮层 |
| 左栏常驻 | `--dsw-specific-sidebar-fill`（42%） | AppFrame 的 `.sidebarCol` 与 SidebarRoot 的 `.root` |

四档定义在 `skin.css` 的「可读底色」段：main 86 / side 78 / input 90 / overlay 94。
颜色固定 `rgb(8, 15, 28)`，alpha 拆成 `--remielle-surface-main/side/input/overlay-alpha`，
默认值只放在 `var()` 的第二个参数里。设置页「底色不透明度」四行滑块按组存
`remielle-dan:surface-*`（0 / 100 合法，坏值按组回退）；运行时把覆盖写到 `<html>` 的
内联样式上，启动时 `applySurfacePct()` 补、插件停用/卸载时 `clearSurfacePct()` 摘。
**不要把这四个 alpha 变量声明进 token 块**：token 块会同时写到 html 与 body，
body 上的声明会盖掉 html 的覆盖，菜单与弹窗（挂在 body 下）只剩回退值。
弱色 token 已按 side 档提亮（`label-tertiary` #AEBECD、`label-caption` #A3B3C4）。
**不要用全局 `opacity` 或 `backdrop-filter` 去改停靠结构**；位置、分栏、折叠继续由 DSH 排版。
改四档默认值要同时改 `skin.css` 的回退、`client.js` 的 `SURFACE_GROUPS.defaultPct` 与文档，
然后跑 `node scripts/check-contrast.mjs` 与 `node scripts/test-contrast-guard.mjs`。
side 这一档同时经 `patches.css` 消息板规则派生气泡自身透明度，不另设存储键；
改 side 默认值或气泡公式要同步核对 README 的五档表与冒烟 / Chromium 验证。

## 会话工作循环

**开工**：读 `claude-progress.md` 的「当前已验证状态」与最近一节；读
`feature_list.json` 里 `in_progress` 的那条。一次推进一条。

**收尾**：`claude-progress.md` 追加 `Session NNN`（目标 / 已完成 / 跑过的验证 /
证据 / 更新文件 / 风险 / 下一步）；结果同步回 `feature_list.json`。
没跑过验证的条目不许标 `passing`——这个项目里"跑过验证"至少意味着**重启过一次并看到了界面**。

## 改样式的边界

1. **`styles/theme.css` 是生成产物，不要手改。** 它由
   `zzz-remielle-dan/skin.css` 的 `:root` 块 + `patches.css` 合成。
   改样式的正确姿势：改源文件 → 跑 `node scripts/build-theme-css.mjs`。
   手改产物会在下次重新生成时被覆盖，且改了什么失去来源。
2. **不要恢复 `skin.json`。** 皮肤形态已退役；恢复它会让这套东西又能被皮肤中心当皮肤读，
   于是同一套视觉有两个入口，互相打架。
3. **不要把本仓库拷进 `~/.dsh/skins`。** 那是皮肤目录，插件不从那加载。
4. **token 块为什么写两遍**（`html[data-remielle-dan]` 和 `html[data-remielle-dan] body`）：
   宿主自己在 `body[data-ds-dark-theme]` 上也定义 `--dsw-*`。自定义属性按最近的祖先生效，
   只写 `:root` 会被 body 上的声明盖掉，颜色根本不生效。`html ... body` 权重更高，能压住。
   **这是踩过的坑，不要"优化"掉其中一份。**
5. **patches.css 里的选择器是全局的**（`[id="root"]`、`a`、`:focus-visible` 等）。
   这是上游设计：注入即生效、移除即复原。0.4.0 起只有一种关闭：设置页按钮请宿主经
   `pluginManager.setPluginEnabled` 停用整个插件；宿主卸载浏览器模块时把**四件一起摘**：
   `html` 上的属性、`theme.css` 的 `<link>`、`BASE_CSS` 的 `<style>`、`#remielle-dan-bg`。
   四件少摘一件会「半脱」，原因写在 `ARCHITECTURE.md` 第十节；不要绕过（例如另挂常驻全局规则）。
6. **设置页分区的样式类 `.remielle-set*` 写在 `zzz-remielle-dan/settings.css`，不要写进
   `client.js`，也不要并回 `patches.css`。** `client.js` 只写结构（`require('react')` +
   `createElement`），颜色走主题 token（`--dsw-alias-*`，取值范围见
   `skin-center/contracts/official-tokens-v1.json`）。
   这份样式与插件同生命周期，停用时随 `settings.css` 的 `<link>` 一起被销毁函数摘掉，
   不再有「插件还在、主题关了、分区裸文字」的关闭态。它只选择 `.remielle-set*`，不碰宿主全局选择器。
7. **墨色与填充成对改。** 本主题是暗色：`label-primary` 是浅墨，
   `label-primary-foreground` / `label-primary-inverted` 是深墨，`button-contrast-fill`
   是浅底。宿主把它们当「填充 ↔ 墨色」成对用（字标徽章、版本徽章、附件关闭按钮），
   单改一个就会出现白底白字或深底深字。0.2.1 修的就是这一对。

## 已知耦合点（改之前先读）

这些地方是"贴着 DSH 内部写的"，DSH 升级时最可能先断。断了不会崩，只会"某块不生效"。

| 耦合点 | 是什么 | 断了的表现 |
|---|---|---|
| `[data-composer-card]` | 输入卡片上的**稳定属性**（DSH 源码 `InputBar.tsx` 给卡片自己加的）；0.2.1 起底色/1px 描边/圆角都由本主题接管 | 输入卡回退成宿主默认（半透明底 + 发丝描边），红字仍在 |
| `--dsw-specific-input-major` | 输入卡底色的 token（`InputBar.module.css` 的 `.card` 读它） | 卡片底色回退成宿主值 |
| `[class*="composerSeat"]` | 输入座位容器（上游皮肤就依赖这个类名片段） | 暗带相关规则失效 |
| `[data-chat-flow]` | 消息流列（`ChatView.tsx:244` 的 `.column`）；**组内容层也带这个属性**（`ChatGroupSeat.tsx:202`，同元素有 `data-step-process-content`）；板规则同时派生板内气泡的 `--remielle-bubble-alpha` | 板消失；若漏掉 `:not([data-step-process-content])`，每个过程组各长一圈框；气泡不随消息板滑块变化 |
| `[data-step-process]` | 过程组的根（`ChatGroupSeat.tsx:194` 的 `.root`）；源码里只出现一次，与 `-body` / `-content` / `-icon` / `-chevron` 是不同的属性名，互不命中 | 过程组那层半透明圆角底消失，过程行与灰字回到裸奔状态 |
| `data-phase` 三值 | `settling` / `hero` / `active`；新会话是 `hero` | 若按 `active` 限作用域，新会话里样式不生效 |
| `[data-conversation-region="chat"]` | 正文区容器（`ConversationContent.tsx` 挂在 `.body` 上，包住滚动区与 composer 座位）；0.2.1 起只放 transparent；`stop-shortcut.ts` 依赖它 | 若被别的主题画上底，会与消息板叠成双层；不会崩 |
| `[data-chat-flow-kind]` | 消息节点的种类属性（`ChatNodeSeat.tsx`） | 用户气泡选择器不命中 |
| `[data-shell-bottom]` | AppFrame 的底栏标记（`AppFrame.tsx:325`）；frame 是唯一直接包含它的 div，用它锁定窗口外壳（`div:has(> [data-shell-bottom])`），不必写哈希类名 | 外壳底撤不掉，壁纸被 frame 的 bg-base 整层盖住；聊天区四周留白也会被侧栏填充色压暗 |
| `[data-global-panel]` | DSH main slot 的共享页面容器（`AppFrame.tsx:61`）；`panelId !== null` 时出现 | 主区页面没有连续可读底；插件页/任务页在亮壁纸上直接透底 |
| `[data-sidebar-right-panel]` | 右栏整块（`SidebarRight.tsx:356`）；在它上面重设 `--dsw-alias-bg-base`，dockkit 的 `.tabHost` / `.emptyTabHost` 会跟着读 | 右栏停靠与「开始」页退回 86% 主区底，透图与层次都不对 |
| `[data-dockkit-float]` | 右栏浮窗的 section（`TabLayout.tsx:90`）；DSH 原本用 `bg-layer-2` | 浮窗在亮壁纸上偏透，浮窗内的字读不清 |
| `[data-shortcut-modal="settings"]` / `[role="dialog"][aria-modal="true"]` / `[data-shortcut-modal="platform"]` / `[data-shortcut-modal="sidebar"]` | 设置窗、通用 Modal、账号全屏层、侧栏抽屉的稳定标记 | 浮层退回 0.46 的 layer-2，亮壁纸下说明字与快捷键发虚 |
| `--dsw-menu-surface-fill` / `--dsw-specific-menu` | 原生菜单材料与自绘 popover 的底色 token（MenuSurface / GoalBar / QueueDock 等） | 菜单与 popover 仍是宿主的半透明底，亮壁纸下不可读 |
| `[data-phase]:has([data-conversation-content])` | 会话根；`data-phase` 在 `ConversationMainPanel.tsx:38`，正文标记在 `ConversationContent.tsx:222` | 会话根仍铺 86% 底，聊天留白与欢迎页看不到壁纸 |
| `.dsh-timeline .timeline-primary` | DSH 时间线设置页的主按钮：DSH 原本把 `--dsw-alias-bg-base` 当前景色；主题在 `patches.css` 固定成 `--dsw-alias-label-primary-inverted` | 「主内容区」拖到 0% 时按钮文字与透明底一起消失 |
| `data-pending-steering` / `data-submission-echo` | pending 用户回显的 `userRow`；板内回显继承消息板派生的气泡值，QueueDock 挂在板外的同名 `data-submission-echo` 走 62% 回退 | `/plan` 后的消息没有气泡；板外回显错误跟随消息板 |
| `settings.section` 槽 | 设置页分区注册点（`ctx.slots.inject(...)` + `ctx.slots.register(...)`） | 分区不出现，主题不受影响 |
| 槽组件里的 `React.useState` / `useEffect` | 0.3.5 的四档滑块与 0.4.0 的停用回执（`disableBusy` / `disableError` / `disableNote`）靠它更新；Builtins 目录有登记，同版本另有实证 | 面板按钮点了不回执；自报里 `hasUseState` 会是 false |
| `ctx.get('pluginManager')` 的 `listPlugins()` / `setPluginEnabled(entryId, false)` | DSH 官方 `@deepseek-ai/dsh-plugin-manager` 的服务；`/remielle-dan/disable` 用它找到本插件条目（`remielle-dan-theme` / `dsh-remielle-dan`）并停用，与插件市场同一份 profile 状态 | 路由返回 503 并提示去插件市场，不偷偷降级成软关；插件外观正常运行 |

依据来源：DSH 仓库 `deepseek-ai/deepseek-harness`，tag **`dsh-v0.2.2-rc.5`**（与本机版本一致）。
关键文件：`packages/client/ui-conversation/src/client/skeleton/InputBar.tsx`、
同目录 `InputBar.module.css`、`ConversationMainPanel.tsx`（`phase` 计算）、
`ConversationRoot.module.css`（`composerSeat` 与 `.body` 定义）、
`ConversationContent.tsx`（`data-conversation-region` / `.scrollBody`）、
`packages/client/ui-chat/src/client/chat/ChatFlow.tsx`（flow 无父节点）、
同目录 `ChatNodeSeat.tsx` / `ChatGroupSeat.tsx`（`data-chat-turn` 等属性）、
`ChatView.module.css`（行间 4 / 12 / 16px 的 `--dsh-chat-flow-gap`）。
注意：本机 `app.asar` 里这些包的 `src/` 源码是随包发布的，可直接解出核对，
不必去 GitHub 翻。解包位置（2026-11-23 实测，别再猜偏移）：

```
文件：D:\DSH\app\resources\app.asar            （单文件，约 209 MB）
[0..3]   uint32 = 4
[4..7]   headerPickleSize                     ← 头 pickle 载荷长度
[8..11]  pickle 载荷首 4 字节
[12..15] jsonSize                             ← 目录树 JSON 的长度
[16..15+jsonSize]  目录树 JSON（{files:{name:{offset,size}|{files}}}}）
数据起点 = 8 + headerPickleSize；文件偏移相对数据起点
```

目录树里按 `dsh/node_modules/@deepseek-ai/<包名>/src/...` 就能拿到未编译的 `.tsx`。
`lib/client.js` 是打包产物（各包自带上百 KB），读源码没用，以 `src/` 为准。

## 改动分级

- **视觉微调**（颜色、遮罩、透明度）→ 改 `zzz-remielle-dan/skin.css` 或 `patches.css`，
  再跑 `node scripts/build-theme-css.mjs`；`client.js` 的 `BASE_CSS` 只放背景层相关。
- **换默认背景图** → 替换 `zzz-remielle-dan/assets/remielle-dan-art.jpg`，文件名不变就不用改代码。
  用户换的那张走设置页，落在 `<DSH_HOME>/remielle-dan/`，**不要写进仓库**（那是用户数据，
  且升级会整体替换插件目录）。
- **改结构**（换行位置、加新层、加动画）→ 先读 `ARCHITECTURE.md` 的「层叠风险」一节。

## 验证方式

插件没有端到端自动化测试；0.3.0 起有两个能复跑的冒烟脚本，但它们证明不了观感。
每条改动按三步验：

0. **冒烟（可选，几秒钟）**：`node scripts/smoke-host-wallpaper.mjs`（40 项）与
   `node scripts/smoke-client-wallpaper.mjs`（82 项）。前者起假 `webServer` + 真 HTTP，
   落盘指向临时 `DSH_HOME`，不碰真实数据；后者用假 DOM + 假 React，覆盖
   0.4.0 的旧软键作废、停用按钮请求、各回执、失败不卸外观、卸载时四件与 `settings.css` 一起清理、
   重新启用恢复已存值；以及底色不透明度四组独立、0/100、设置分区重渲染、按组存储、坏值独立回退、
   存储不可用、恢复默认、第二根滑块随动说明、四组壁纸预览。宿主脚本覆盖 `/disable` 的
   405、503、200 applied / restart-required、409 overridden / 只读条目、502 error。
   只证明逻辑没断，不证明好看。另有一条 `node scripts/check-contrast.mjs`：
   结构（不许有中性静态声明、10 条解耦别名 + 4 档共享可读底 + 4 条 alpha 回退必须在，
   alpha 变量不许声明进 token 块）+ 25 组前景/背景对比度（含纯白壁纸的亮底组），
   失败返回非 0；发布工作流在 `npm pack` 前跑它。它自己还有一条自测
   `node scripts/test-contrast-guard.mjs`：未改动必须通过，在**任意**规则块里
   注入中性静态声明都必须被拒，亮底四个负例（主区过透 / 弱色回退 / 输入卡过透 /
   删掉 side 底）与两个 alpha 负例（写死底色 / 把 alpha 声明进 token 块）也必须被拒。
   护栏看不见的坏比没有护栏更危险，这条自测防的就是「护栏悄悄失效」。
1. **静态**：`package.json` 可解析；`host.js` / `client.js` 过 `node --check`（复制成 `.mjs`）；
   `styles/theme.css` 花括号配平；`host.js` 依赖的文件都在。
2. **装载**：只改样式（`zzz-remielle-dan/*.css` → 重新生成 `styles/theme.css`）时，
   刷新页面即可：`/remielle-dan/theme.css` 的路由是 `no-store`。改了 `client.js` /
   `host.js` / profile 才必须重启。
3. **观感**：四处各看一眼——侧边栏文字、设置页、代码块、明暗外观切换。
   设置页里点「停用 Remielle Dan 插件」：DSH 若支持 HMR 应整条插件卸下（外观、分区、路由一起退场，
   整页原生，不留半脱）；若回执是 restart-required 则界面明确提示重启。回到插件市场「已安装」把
   dsh-remielle-dan 拨回，应完整恢复启用时的外观、壁纸与四档数值。两向各走一遍才算验收。
   消息区另看一眼：用户消息有气泡、AI 一轮读作一整片（行间不露亮缝）、
   对话板有 1px 青边与圆角 20，且**背景不模糊**（隔着板看壁纸是清晰的）、
   过程组是一整块半透明圆角底（2026-11-27 起），不是板套板。
   0.3.5 的亮底改动另看五处：Windows 外壳与中栏留白、插件管理页与任务页的滚动标题栏、
   右栏停靠 / 开始页 / 浮窗 / 全屏 / 折叠、设置 / 菜单 / 账号全屏、新会话与已有会话的输入区。
   每处都用当前亮色壁纸、默认壁纸和纯白底各对一次；看「字是否站得住」与「是否过暗」。
   底色不透明度另看四点：四行滑块分别拖到 0 / 100 / 中值，右侧百分比与界面同步；
   右栏与聊天板、输入卡、设置与菜单各自由对应档变化；停用插件再回插件市场启用、刷新后值还在；
   「恢复默认」后四行回 86/78/90/94，存储键消失。用户气泡另看：拖动第二根滑块时
   板内气泡与回显随动、板外队列与过程组固定 62%、90% 起气泡实色靠描边区分。
   时间线设置页的主按钮在「主内容区」0% 时字仍清楚。

第 3 步只能人眼。观感问题不要靠猜，先要现象（报错文本 / 截图 / 哪个区域不对）。

## 不要做的事

- 不要给 DSH 本体打补丁，也不要改 `app.asar` 里的东西。
- 不要在 `host.js` 里做重活：它是薄桥，只发文件、把用户选的图落盘，并把停用请求转交 DSH
  `pluginManager`。不要在里面塞会话、缓存、定时任务这类东西，也不要自己改 profile 文件模拟停用。
- 不要往 `client.js` 里塞业务逻辑（它只该改外观）。
- 不要用逐个节点的背景去拼一整轮气泡，结果一定是一摞卡片。
  （给过程组的**真容器**加一块底不算这一类，见「消息区的形状」。）
- 不要用 `margin: 0` 强行压平聊天原生间距，那会丢掉 DSH 自己的 4 / 12 / 16px。
- 不要用 DOM 包裹 React 聊天节点，也不要在聊天区加容器层：流式更新时 React 的插入/删除会错位。
  一轮的形状由面板的底给出，不需要再画框。
- 不要为了"看起来更整齐"去合并 `styles/theme.css` 与 `zzz-remielle-dan/` 下的源文件——
  两者的关系是"生成产物 / 源"，合并了就没法追溯改动来自哪。
- 0.4.0 起只有一种关闭：宿主经 `pluginManager` 停用整个插件，卸载时四件同进同退，
  理由见 `ARCHITECTURE.md` 第十节。不要把旧的浏览器本地软开关（只摘外观、插件仍运行）加回来，
  也不要新增第二种「关法」（隐藏、`pointer-events: none`、把整页透明度调低或前端假装已停用）。
- **不要重映射中性静态色阶**（`--dsw-static-neutral-*` / `--dsw-static-neutral-bluish-*`）。
  它表达绝对明暗（00 最亮 ↔ 1000 最暗）、两套外观下取值相同，而 DSH 的别名层直接引用它；
  改了它，一批主题没有显式覆盖的别名会跟着翻面。主题的颜色一律写别名层（`--dsw-alias-*`），
  改完跑 `node scripts/check-contrast.mjs`。0.3.4 修的那类「Tooltip / Toast 黑字深底、
  卡片浅底浅字」就是反接它造成的，理由见 `ARCHITECTURE.md` 第五节之二。

## 编辑本文件

本文件只描述**当前已成立的事实**。目录变了、边界变了才改它，并同步
`README.md` 与 `ARCHITECTURE.md`；三处不许互相矛盾。
