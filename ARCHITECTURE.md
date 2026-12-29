# ARCHITECTURE

本文件回答：DSH 怎么把一套视觉装进去、这个插件在哪几个点上接住它、以及哪些地方会坏。

## 一、为什么是插件而不是皮肤

DSH 本体不认识"皮肤"。它认识的扩展单位只有插件（bundle + 客户端模块）。

"皮肤"是皮肤中心插件（`@linxin666/dsh-client-ui-skin-center`）自己定义的一套格式：
`skin.json` 清单、三层覆盖契约、`$DSH_HOME/skins/<id>/` 目录扫描。用它就等于依赖它。

两条路的差别：

| | 皮肤 | 插件（本项目） |
|---|---|---|
| 生效方式 | 设置里点"应用" | 装载即生效（`immediately: true`） |
| 生效时机 | 刷新页面 | **重启 DSH** |
| 依赖 | 必须有皮肤中心 | 无第三方依赖 |
| 视野 | 只能改颜色与背景 | 能改颜色、背景、层叠、加动画 |
| 抗宿主改版 | 皮肤中心挡了一层 | 直接贴页面结构，更脆 |
| 卸载 | 换一个皮肤 | 从 bundles 移除 + 重启 |

## 二、两半结构

一个 DSH bundle 由宿主半边与浏览器半边组成，用一个 `package.json` 挂在一起：

```
package.json
  main:    "./host.js"      → 宿主半边（Node 里跑）
  exports["./client"]: "./client.js"  → 浏览器半边
  dsh.bundle.patch: "./cordis.patch.yml" → 装载声明
  dsh.client: { platform: "web", immediately: true }
```

三处契约同时成立才算"能装"：

1. `cordis.patch.yml` 插入的那一行，`name` 必须等于包名；
2. 包名必须等于 `client.js` 里 `__ModuleLoader__.load({ id })` 的 `id`；
3. `client.js` 的 factory 最后必须 `exports.apply` / `exports.inject` / `return module.exports`。

任何一处写错，表现都是"装了但没反应"。

## 三、加载链路

```
profile 的 package.json
  dependencies: dsh-remielle-dan = link:<仓库>
  dsh.profile.bundles: [..., "dsh-remielle-dan"]
        │
        ▼  重启时
  宿主 host.js → apply(ctx)
        │   ctx.webServer.register 注册六条 exact 路由：
        │     /remielle-dan/theme.css、/remielle-dan/settings.css（分区样式）、
        │     /remielle-dan/art.jpg（当前壁纸）、
        │     /remielle-dan/wallpaper（GET/POST/DELETE 换壁纸）、
        │     /remielle-dan/disable（POST 停用整个插件，0.4.0 起）、
        │     /remielle-dan/report（前端自报，写 .client-report.log）
        │   ctx.effect(() => dispose) 登记销毁
        ▼
  浏览器加载 client.js → factory → apply(ctx)
        │   加载即完整生效（0.4.0 起；旧本地软开关退役）：
        │   1. <html> 打 data-remielle-dan
        │   2. <link rel=stylesheet href=/remielle-dan/theme.css>
        │   3. <style> 背景层的基础规则
        │   4. <div id=remielle-dan-bg>
        │   5. 挂 <link href=/remielle-dan/settings.css>（只选择 .remielle-set*）
        │   6. 向官方设置页注册 settings.section 分区（id remielle-dan）
        ▼
  样式生效

第 1–4 步由 `createThemeRuntime()` 的 `attach()` 一次建齐；关闭只有一种：设置页按钮请求宿主
`pluginManager.setPluginEnabled(本条目, false)` 停用整个插件，见第十节。插件被停用/卸载时
DSH 卸载客户端模块，`ctx.effect` 的销毁函数把四件与 `settings.css` link 一并摘掉。
```

**副作用都挂在 `ctx.effect` 上**：0.4.0 起主题只留一条总销毁（`theme.dispose()`，内部把四件一起摘），
另有自报定时器、`storage` 监听、以及 `settings.css` 的 `<link>`。
插件被停用后页面能干净退回原生外观，`<head>` 里不留残余。

## 四、背景层

皮肤中心用 `contributes.backgroundMedia` 交背景，铺法由宿主决定；插件得自己画：

```
<div id="remielle-dan-bg">   position: fixed; inset: 0; z-index: -1;
  background-image:
      linear-gradient(遮罩),                    ← 写在前的在上层
      var(--remielle-bg-image, url(/remielle-dan/art.jpg));
```

第二层从 0.3.0 起是变量：换壁纸只改这个变量（写在背景层的 inline style 上，
优先级压过 BASE_CSS 里的这条规则），渐变与位置尺寸仍归 CSS 管。
变量没定义时 fallback 就是默认插画，所以没换过壁纸时行为与 0.2.1 一致。

同时 `html` 与 `body` 的 `background-color` / `background-image` 被强制 `transparent`，
让这层能透出来。

**层叠风险**（已实测通过，但仍是潜在风险）：`z-index: -1` 只有在父元素不创建层叠上下文时才稳。
若 DSH 的界面容器自带不透明背景或建立了层叠上下文，这层会被整个盖住，表现是"背景没出来"。
上游 `patches.css` 里的 `[id="root"] { background: none; }` 正是为了缓解这类问题。

## 五、CSS 分层与 token 为什么写两遍

`styles/theme.css` 由三部分组成：

1. **token 重映射**（143 个 `--dsw-*`，全库自定义属性共 174 个）—— 同一份声明写两遍：
   `html[data-remielle-dan] { … }` 与 `html[data-remielle-dan] body { … }`。
   原因：宿主在 `body[data-ds-dark-theme]` 上也定义同名变量。自定义属性按**最近的祖先**
   生效，只写 `:root` 会被 body 上的声明盖掉，颜色不生效。
2. **body 级规则**（滚动条、选中色、暗色底）—— 全部挂了作用域前缀。
3. **`patches.css` 全文** —— 原样保留，选择器是全局的（设计如此：注入即生效、移除即复原）。

## 五·二、静态色阶是常数，不是调色板

**这一条是 0.3.4 用一次事故换来的，不要重犯。**

DSH 的 token 分两层，分工不可换：

| 层 | 例子 | 性质 | 主题能不能改 |
|---|---|---|---|
| 静态层 `--dsw-static-*` | `neutral-bluish-00` = `rgb(255,255,255)`，`1000` = `rgb(15,17,21)` | 原始色值，**两套外观下取值相同**，表达「绝对明暗」：00 最亮、1000 最暗 | **不能** |
| 别名层 `--dsw-alias-*` | `tooltip-label` / `card-fill` / `bg-layer-2` | 语义层，按明暗模式取不同步进 | 这才是主题该改的地方 |

### 事故

0.3.3 及以前，`skin.css` 把 `neutral` 与 `neutral-bluish` 两族整体反接（`00` 写成近黑
`#071321`、`1000` 写成近白 `#F8F3F5`），共 35 条。主题自己的 CSS 从不直接读这些变量，
坏点于是全部藏在 **DSH 的默认别名**里：

- DSH 定义 132 条 `--dsw-alias-*`（另有 3 条 `onboarding-*` 定义在 `dsh-client-ui-theme`
  自己的 CSS 里），主题显式覆盖 87 条，**48 条仍按静态层取色**。
- 修前其中 25 条直接或间接依赖中性色阶。`tooltip-label` 是最纯的一例：DSH 把它写成
  `var(--dsw-static-neutral-bluish-00)`，没有兜底，于是白字变成近黑字、压在主题的深色
  `tooltip-bg` 上，对比度 1.10:1。

### 别名层之外的两条路

「只覆盖别名层就安全」的假设不成立，DSH 有两条路绕开它：

- 文件类型图标直接读静态色阶：`._other_1wejo_32 { --dsh-file-type-default-color: var(--dsw-static-neutral-bluish-300) }`。
- 引导页读的是别名，但那三条别名本身由静态色阶组合而来（`onboarding-*`：bluish-00 / 850 / 1000）。

两条路都不落在主题能改的别名层上，只能让静态层保持原值。这正是 0.3.4 选择「恢复静态色阶」
而不是「逐条补别名」的原因。

### 规则

1. 中性静态色阶一律不动；要调颜色，写别名层。
2. 恢复静态层之后，凡「浅色状态色上压字」「浅色外观里会取到浅色默认值」的别名，
   必须在主题里显式给值。0.3.4 补的 10 条就是这批，逐条用途写在 `skin.css` 的
   「静态色阶解耦」段。
3. `scripts/check-contrast.mjs` 是这道规则的守卫：出现中性静态声明、缺那 10 条别名、
   缺共享可读底、或任一前景/背景对跌破阈值，都返回非 0；发布工作流在 `npm pack` 前跑它。
   0.3.5 起它另有一组「亮底」回归：把背景叠在纯白壁纸上，检查主区 / 右栏 / 聊天板 /
   浮层 / 输入卡的字仍有 4.5:1；同时检查四档 surface 都保留可被滑块覆盖的 alpha 回退，
   并禁止把这四个 alpha 变量声明进 token 块。脚本顶部的兜底表是 DSH 0.2.2-rc.5 的暗色默认值，
   **升级 DSH 时要复核**。

### 浅色外观的边界

DSH 的别名在明暗两套外观下取值不同。主题自称 Dark-only，但「Dark-only」只保证主题
自己写的值，管不住没被覆盖的别名——它们在浅色外观里会取到浅色默认值。0.3.4 用
10 条覆盖钉住了被点名的 token（卡片、扫光、文档预览、引导页、彩色底上的字），
**不承诺整个浅色外观一致**：菜单分组头（`menu-group-header-fill` 是显式浅色）与
JSON 树颜色（显式两套色值）仍是既有残留，与本次无关。

## 五·补、输入区的三处覆盖

输入区是本题材改动最集中的地方，三处互相独立：

| 效果 | 机制 | 依赖的选择器 |
|---|---|---|
| 去掉那道暗带 | 删掉 `composerSeat:before` 的 `linear-gradient` + `backdrop-filter`，保留 `background: none`（压宿主自己的底色） | `[class*="composerSeat"]` |
| 文字与光标变鲜红 `#FF4D4D` | 直接给编辑元素上 `color` / `caret-color` | `[data-composer-card]` |
| 1px 紫细边 + 圆角 20 | 卡片上直接写 `border: 1px` 与 `border-radius: 20px`，投影用 `var(--dsw-shadow-lv2)`；0.2.1 起没有光晕 | `[data-composer-card]` |

两个容易踩的点：

1. **卡片原本没有边框宽度。** DSH 的 `.card` 写着 `border: 0`，细线由 elevation 系统的
   发丝描边画。0.2.1 起直接给卡片写 `border: 1px`（`box-sizing: border-box`，外层尺寸
   不变），那条发丝就不需要了；`--dsw-elevation-stroke-color` 仍留着给别处读。
2. **作用域不能挂 `data-phase="active"`。** `phase` 有三个值（`settling` / `hero` / `active`），
   新会话是 `hero`；挂 `active` 会让欢迎页的大输入框不生效。卡片属性
   `[data-composer-card]` 才是三种状态共有的。

## 六、卸载与回滚

| 目标 | 动作 |
|---|---|
| 停用整个插件（推荐） | 设置页 → Remielle Dan → 「停用 Remielle Dan 插件」；或到插件市场拨灭 `dsh-remielle-dan`（0.4.0 起只有这一种关闭，两处同一份宿主状态） |
| 手工停用 | 从 `dsh.profile.bundles` 删 `"dsh-remielle-dan"` → 重启 |
| 彻底卸载 | 再删 `dependencies` 里那条 → profile 目录跑 `pnpm install` |
| 只回退视觉 | 纯 CSS 改动：改源（`skin.css` / `patches.css`）后跑 `node scripts/build-theme-css.mjs`，刷新即可（路由 `no-store`）。`client.js` 改动要重启 DSH；背景层与设置页分区都在 `client.js`。 |
| 回退整个 profile 配置 | `package.json.bak-remielle-20261122-1900` |

## 七、已验证与仍未知

原先列的三件"未验证"，在 2026-11-22 已全部实证：

1. ✅ **token 双写压住了宿主定义**——界面整体确实换了色。
2. ✅ **背景 `-1` 层没被界面容器挡住**——背景图可见。
3. ✅ **`immediately: true` 装载即生效**——没在设置里点任何开关，界面就是主题外观。

2026-11-24 的本地外观软开关曾验证过「四件一起摘装、不半脱」；该机制已在 0.4.0 退役。

4. ✅（历史）0.2.0–0.3.x 的浏览器本地外观软开关在真机翻转六次、跨三次重启保持；
   它只摘外观、插件仍运行，这正是 0.4.0 要改掉的名实不符。
5. ✅ **0.4.0 插件级停用**：宿主与客户端冒烟已覆盖按钮、路由、`pluginManager` 回执、失败不卸外观、
   卸载清理与重新启用恢复；当前运行页已出现 `build: "0.4.0"` 自报。2026-12-20 作者在重启后的
   真机上完成「设置页停用 → 回插件市场重开」的完整两向验收并确认成功。

仍未未知的只剩一件：**DSH 升级后这些耦合点会不会断**。断了不会崩，表现是"某块不生效"，
清单见 `AGENTS.md` 的「已知耦合点」。

另外，消息区的形状（用户气泡 + 消息板）见下一节。

## 八、消息区：为什么是「一层底」而不是「一轮一框」

### 先说 DSH 原生的结构

一轮 AI 回复在 DOM 里**没有容器**。依据 `dsh-client-ui-chat/src/client/chat/ChatFlow.tsx:25`
的注释（"Render the flow without adding a DOM parent"）：它返回一个数组，所以过程头、
工具调用组、正文、耗时行是同一列里的**兄弟节点**，直接挂在正文列下。

- 每个兄弟节点是一个 `div`，带 `data-chat-flow-kind`（种类）、`data-chat-turn`（第几轮）
  等稳定属性（`ChatNodeSeat.tsx:153-164`）；工具调用组的外壳同样带 `data-chat-turn`
  （`ChatGroupSeat.tsx:191-194`）。
- 兄弟之间的缝由外边距给出：默认 4px、回答段 12px、过程头之后 16px
  （`ChatView.module.css:82-143`）。**这些缝天生透明。**
- 缝之所以看不见，是因为正文面板本身有一层底：`ConversationRoot.module.css:7`
  写着 `background: var(--dsw-alias-bg-base)`，原生值是 `rgb(21, 21, 23)`。

所以「一轮看起来是一整块」不是靠容器画出来的，是靠**底**托出来的。

### 本项目怎么接（0.2.1 起）

0.1.5 把 `--dsw-alias-bg-base` 改成 `transparent`（为了让壁纸透上来），
缝就露成壁纸，一轮被读成几片。0.1.6 把那一层补回正文区；0.2.1 又往下挪了一层：

```css
[data-conversation-region="chat"] { background-color: transparent; }

html[data-remielle-dan] [data-chat-flow]:not([data-step-process-content]) {
  background-color: var(--remielle-surface-side); /* 78% 深蓝灰，亮壁纸上的可读底 */
  --remielle-bubble-alpha: calc(0.1364 / max(0.1364, 1 - var(--remielle-surface-side-alpha, 0.78)));
  border: 1px solid rgba(103, 220, 231, 0.12);
  border-radius: 20px;
  padding: 12px 14px 20px;
}
```

0.3.5 起 `--dsw-alias-bg-base` 不再是 `transparent`，而是 86% 的可读底；壁纸改由
外壳、会话根与欢迎页留白显式展示（见第十二节）。板底仍是“一层底”而不是逐轮画框，
只是从 30% 提到 78%：亮壁纸上正文与时间才有 4.5:1，板外仍是完整壁纸。

- 挂载点 `[data-chat-flow]` 是 `ChatView.tsx:244` 的 `.column`（`max-width:
  var(--dsh-chat-content-width)`、`margin: 0 auto`），只包消息流；输入座位是它的
  兄弟分支，所以板外就是壁纸。kimino 画板用的也是这一层。
- 为什么换层：`[data-conversation-region="chat"]` 把滚动区与 composer 座位一起包住
  （`ConversationContent.tsx:196-204`），底画在那里，输入卡永远在板里。
- **同一属性有两个落点**：`ChatGroupSeat.tsx:202` 的组内容层也带 `data-chat-flow`，
  同元素还有 `data-step-process-content`。所以选择器必须带
  `:not([data-step-process-content])`；不带的话每个过程组各长一圈框。
- 不加 `backdrop-filter`：要的是透明，不是毛玻璃。
- 板的内边距是 12/14/20；`.textInteraction` 是绝对定位的兄弟面，加内边距后
  选区浮层可能偏移，验收时要专门选一段正文看。

### 用户气泡

- 选择器：`[data-chat-flow-kind="user"]`、`[data-chat-flow-kind="steering"]`、
  `[data-pending-steering]`、`[data-submission-echo]`。
- 前两类是 durable flowItem；后两类是 pending 回显的 `userRow`。
  `/plan` 之后的消息没气泡，就是漏了后两类。
- 底、边、圆角、阴影都在 `patches.css` 的同一条规则里；不要只改其中一类。
- 0.1.7 起上底的是内层 `[data-message-bubble]`（`UserContent.tsx:47`）；外层只在
  没有内层气泡时兜底，用 `:not(:has([data-message-bubble]))` 判。
- 2026-12-14 起板内气泡透明度从消息板规则派生（唯一派生位置）：
  `--remielle-bubble-alpha = calc(0.1364 / max(0.1364, 1 - var(--remielle-surface-side-alpha, 0.78)))`，
  等价于合成不透明度 `min(1, B + 0.1364)`；默认 side 78% → 气泡自身 62%（叠加 91.64%），
  90% 起为 100% 实色，由既有描边区分。板内普通用户气泡与 `PendingSteeringBubble` /
  `PendingSubmissionBubble` 的回显都位于 `[data-chat-flow]` 内，继承这个值。
- 作用域按元素是否在消息板内：`QueueDock.tsx` 在消息板外也会生成
  `data-submission-echo`（`QueueDock.tsx:350`），没有板祖先，沿用 `html` 上的 62% 回退；
  过程组在自身规则里固定 62%，不读派生值。

### 过程组的一层底（2026-11-27，作者要求）

一轮里散落的过程行（运行命令 / 搜索文件内容 / 思考）原本直接浮在板上。作者报这些
灰色辅助文字读不清，给的参照是 kimino：把整组过程行包进一块圆角深底。要求照做，
唯一改动是底不做实心。2026-12-14 起它固定在 62%，不继承消息板派生的
`--remielle-bubble-alpha`（过程组位于板内，否则会随 side 滑块变深或变透）。

```css
html[data-remielle-dan] [data-step-process] {
  background-color: rgba(8, 15, 28, 0.62);
  border: 1px solid rgba(103, 220, 231, 0.16);
  border-radius: 14px;
  padding: 8px 12px;
  --dsw-alias-label-tertiary: #AEBECD;   /* 组内提亮，只在组内生效 */
  --dsw-alias-label-secondary: #D8E1EA;
}
```

- **落点**：`ChatGroupSeat.tsx:194` 的 `.root`。该属性源码里只出现一次，与
  `-body` / `-content` / `-icon` / `-chevron` 是不同的属性名。
- **固定 62%**：过程组在消息板内部，若读父级派生的 `--remielle-bubble-alpha` 会跟着
  「右栏与聊天消息板」滑块变化；所以规则里直接写死 `rgba(8, 15, 28, 0.62)`。
- **与「逐节点加背景」的区别要说清**：那条作废的路线是给**兄弟节点**逐个加背景，
  拿背景去拼「一轮」的形状，而一轮在 DOM 里没有容器，所以必然拼成一摞卡片。
  这里加底的对象是**真实存在的祖先容器**，成员是它的后代。不是拼，是托。
- **为什么不用 `data-step-process-content`**：那是内层内容层，会漏掉标题行，而且它带
  `data-chat-flow`，会被上面「把 `[data-chat-flow]` 压平」那条清掉。
- **为什么「已完成，用时…」不套底**：那行不在组里。它由 `TurnProcessNodeView` 渲染，
  kind 是 `turn-process`，以 `groupTree: 'turn'` 建立（`turn-process.ts:334-340`），
  按 `isAtOrOutside(node,'process')` 被判为组外，于是成为 `.column` 下的独立行。
  它是一整行操作栏，套底会成一条横带；改为只提亮 `turn-process` 内的两个 token。
  规则里一并写了 `turn-tail`，那是冗余保险，不是这一行。
- 未加 `overflow: hidden`：折叠体 `[data-step-process-body]` 自带
  `max-height: min(400px,50vh)` + `overflow-y: auto`，滚动内容已被裁。未加 `backdrop-filter`。

### 已经作废的路线（不要再捡回来）

- **逐节点加背景**：结果是一摞卡片。
- **`margin: 0` 压平行距**：破坏 DSH 自己的 4 / 12 / 16px。
- **用 DOM 包裹 React 节点**：流式更新时 React 的插入/删除可能报错或错位。
- **给每轮画一张绝对定位的纸（`installTurnPaper`）**：0.1.6 整段删除。
  它必须靠测量去追 React 的每一次重排，而原生结构里根本没有容器可依。
  历史过程见 `SNAPSHOT-一轮一纸-20261123.md`。

### 两条踩过的坑

1. **源码里看到的属性，不等于运行时 DOM 上一定有。** 0.1.4 按 `assistant` 写选择器，
   实测命中 0 个（AI 正文的 kind 是 `assistant-step`）；0.1.6 发现
   `[data-disclosure-header]` 在当前版本源码里根本不存在，挂在它上面的两条规则从未生效。
2. **删规则前先确认它有没有在起作用。** 0.1.5 为「纸」写的那批透明规则，
   在纸退役后只剩副作用（抹掉原生悬停、让排版偏离原生），所以整段删除而非保留。

## 九、设置页分区（0.1.7 建，0.3.5 加底色滑块，0.4.0 改插件停用按钮）

0.1.7 删掉了右下角的透明度浮窗，改为向 DSH 官方设置页注册一个分区。分区最初是**只读占位**：
先把位置占住，可调的控件留待后续版本。0.2.0–0.3.x 曾装浏览器本地外观软开关（2026-12-20
0.4.0 退役，改为唯一的「停用 Remielle Dan 插件」按钮，见第十节）；0.3.0 加了壁纸；
0.3.5 起又多了「底色不透明度」四行滑块（见本节末）。

### 槽与注册形状

```
ctx.slots.inject('settings.section', () => ctx.slots.register({
  name: 'settings.section',
  id: 'remielle-dan',
  order: 40,
  label: 'Remielle Dan',
}, RemielleSection));
```

组件是**普通 React 函数组件**，作为 `register` 的第二个参数传入；它不是配置、也不用构建。

| 字段 | 取值 | 理由 |
|---|---|---|
| `name` | `settings.section` | 官方设置页的分区槽，写别的名字不会出现在设置里 |
| `id` | `remielle-dan` | 与包名、client 模块 id、patch name 同一串，出问题好对照 |
| `order` | `40` | 设置页按 order 升序排；yammory-system 用 `16`，我们排在它后面，不插队 |
| `label` | `Remielle Dan` | 设置页里显示的分区名 |

模块级 `inject` 也从 `[]` 改成 `['slots']`——注册要用到 slots 服务。

### React 从哪来

`require('react')` 由宿主的模块系统提供（同版本 DSH 实证，不是打包进来的），
拿到的就是宿主那份 React，所以可以直接 `createElement`、不需要 JSX、也没有构建步骤。

### 为什么停用走 pluginManager，壁纸滑块不走 configForms

插件本体的启停由 DSH `pluginManager.setPluginEnabled` 管：它改 profile 的启用状态，并在有 HMR 时
重排运行树；插件市场那一行开关认的也是这份状态（详见第十节）。`configForms` 存的是插件配置，
改完还要重启或重载。设置页里的壁纸与底色滑块属于即时界面状态，继续留在浏览器里，点一下即时反馈。

一个只读值是**渲染时现读**页面计算样式拿到的（输入文字颜色）。
消息板底不再是只读行：0.3.5 起由「右栏与聊天消息板」滑块直接显示百分比；
2026-12-14 起气泡透明度也不再是只读行，改由该滑块下方的「用户气泡随聊天消息板调节」
说明承接（实际值由 CSS 从 side alpha 派生，不再通过 `getComputedStyle` 读旧值）。
自报里 `board` 字段仍是那块板（0.2.1 起）；`chatRegion` 只剩「外壳是否透明」这一个用途。
这样以后改 CSS，设置页不会显示旧数字；代价是这行数字反映的是「当前页面」而非「配置里的值」。

### 失败降级

整段注册放在 `apply()` 的**末尾**，并包在独立的 `try/catch` 里。它是本轮唯一可能连累
整体的地方，所以放在最后：失败只会少一个设置分区，主题照常生效。
结果会写进前端自报：`settingsSection` 为 `ok` 或 `failed: …`，另有 `bubblePanel: 'removed'`。

顺带：浮窗当年写的 localStorage 键 `remielle:bubble-alpha` 在启动时 `removeItem` 清掉，
免得以后有人以为还有东西在读它。`patches.css` 的
`html[data-remielle-dan] { --remielle-bubble-alpha: 0.62; }`（0.2.1 从 55% 调到 62%）
是板外回退值：板内由消息板规则按 side 滑块派生，过程组固定 62%，
运行时没有东西改写这个变量。

### 样式放在哪

分区的样式类 `.remielle-set*` 写在 **`zzz-remielle-dan/settings.css`**，`client.js` 只写结构。
它**不走生成脚本**（用不到 `skin.css` 的 token 块），由 `host.js` 直发（`/remielle-dan/settings.css`），
`client.js` 在 `apply()` 里挂一条 `<link>`，它与插件同生命周期。

为什么不像别的样式那样并进 `theme.css`：0.2.0–0.3.x 的本地软开关只摘 `theme.css`，插件与分区
仍活着，分区样式若写在 `theme.css` 里就会剩一屏裸文字（0.3.0 及之前就是这样）。0.3.1 起它独立
成文件；0.4.0 取消那种半关态后，插件停用即整体卸载，`ctx.effect` 销毁函数把两条 link 一起摘掉。
单独成文件仍让设置页样式与生成的 `theme.css` 解耦，方便单独调整。

颜色仍然全部走 `--dsw-alias-*`：插件启用时跟主题 token 走；停用后这条 link 不再存在，页面由宿主接管。
每个 token 都在 `skin-center/contracts/official-tokens-v1.json` 的 329 条里，不写死色值。

### 底色不透明度（0.3.5）

位置在「壁纸」卡下面，四行：主内容区 / 右栏与聊天消息板 / 输入卡 / 菜单与弹窗。
每行是原生 `<input type="range">`，`min=0 max=100 step=1`，行尾一个 `<span>` 显示当前百分比。
范围输入支持方向键、Home / End、触控和焦点。每行预览把当前壁纸分成左右两部分，
右侧读取与实际页面相同的 `--remielle-surface-*` 叠色。设置窗口打开时也能直接看到拖动效果。

**值住在哪**：`client.js` 的 `SURFACE_GROUPS` 是四组的唯一清单
（`key / label / note / alphaVar / storeKey / defaultPct`）。每组一个 localStorage 键
`remielle-dan:surface-main|side|input|overlay`，值是十进制整数字符串。
不存一个 JSON 整包：两个窗口可以同时拖不同的组，整包写入会让后写的那个覆盖另外三组；
按组写只碰自己的键。读取时 `parseSurfacePct` 只接受 0–100 的整数，
缺失、小数、负数、越界、非数字都按组回退 `defaultPct`；0 与 100 合法。
`storage` 事件按 key 找到对应组，只同步那一组；`event.key === null`（`clear()`）时四组一起回读。
坏值只回退、不修复，避免读一次就改写用户的存储。

**运行时**：`createThemeRuntime` 持有一份 `surfacePct` Map，和 `bgImage` 一样放在闭包里。
`attach()` 在背景层之后调用 `applySurfacePct()`，把四组百分比写成 `<html>` 内联的
`--remielle-surface-*-alpha`（`0.86` / `0` / `1` 这样的字符串）；`detach()` 先 `clearSurfacePct()`
再拆四件，`dispose()` 走同一条 detach。关掉设置页只是组件卸载，内联变量仍在，所以外观继续生效；
刷新、或停用后重新启用，runtime 从四个键恢复。

**为什么写在 html、为什么 token 块不能声明 alpha**：token 块生成两份
（`html[data-remielle-dan]` 与 `html[data-remielle-dan] body`），body 那份是菜单 / 弹窗的祖先。
若 alpha 默认值写进 token 块，body 会声明同名变量，盖掉从 html 继承下来的覆盖，
菜单与弹窗就永远是回退值。所以默认值只放在
`rgba(8, 15, 28, var(--remielle-surface-*-alpha, 0.86))` 的第二个参数里，运行时只写 html 内联。
`check-contrast.mjs` 对这两条都有结构检查，`test-contrast-guard.mjs` 有对应负例。

**恢复默认**：`resetSurfaces()` 把四组内存值设回 `defaultPct`、重新 apply、删除四个存储键。
删键而不是写默认值，是为了以后改默认值时「没动过滑块的人」能跟着新默认走。

**气泡跟随（2026-12-14）**：side 滑块同时驱动聊天板与板内用户气泡，仍只用
`remielle-dan:surface-side` 一个存储键。派生只在 `patches.css` 的板规则一处：
`--remielle-bubble-alpha = calc(0.1364 / max(0.1364, 1 - var(--remielle-surface-side-alpha, 0.78)))`，
合成不透明度 `min(1, B + 0.1364)`；默认 78% → 气泡自身 62%（叠加 91.64%），
90% / 100% → 100%。板内普通气泡与待发送回显继承它；过程组固定 62%，
板外 QueueDock 的 `data-submission-echo` 沿用 html 上的 62% 回退。
设置页「右栏与聊天消息板」行下方显示「用户气泡随聊天消息板调节」，
旧的固定「用户气泡透明度」只读行与专用读取代码已移除。

**停用插件**：0.4.0 起没有本地「关主题」态，`surfaceCard` 随插件启用常驻。宿主停用插件时
整个客户端模块连同分区卸载，四档覆盖由 `dispose()` 清掉；重新启用时按存储值恢复。

**时间线主按钮**：DSH 的 `.dsh-timeline .timeline-primary` 用 `--dsw-alias-bg-base` 当前景色，
主内容区拖到 0% 时会一起透明。`patches.css` 把它固定成 `--dsw-alias-label-primary-inverted`，
与浅色 `label-primary` 底成对，不受滑块影响。

### 依据

契约抄自本机已在工作的 yammory-system 插件 `D:\GitHub_place\plugins\记忆系统\client\client.js`
（同版本 DSH，非猜测）：它的注册在 `2449–2455` 行，`require('react')` 在 `26` 行。

## 十、插件级停用（0.4.0；0.2.0–0.3.x 的本地软开关已退役）

0.2.0–0.3.x 曾有一个浏览器本地外观软开关：点一下只摘外观四件，插件继续运行，再点恢复。
它留下了「关闭」一词既指外观又指插件的歧义，设置页那只按钮也无法真正停用插件。
2026-12-20 的 0.4.0 把它整个退役：**插件在运行，外观就完整生效；要关就连插件一起停用**。

### 唯一的关闭路径

设置页顶部按钮（`data-action="disable-plugin"`，文案「停用 Remielle Dan 插件」）
→ `POST /remielle-dan/disable` → `host.js` 取 `ctx.get('pluginManager')`
→ `listPlugins()` 找自己的运行条目（优先 `patchId === 'remielle-dan-theme'`，其次同名 `entryId`，
兜底 `moduleName === 'dsh-remielle-dan'`）
→ `manager.setPluginEnabled(row.entryId, false)`。

这条路径与插件市场里拨灭 `dsh-remielle-dan` 读写同一份宿主 profile 状态，不另存第二份。
插件市场那条来自 dsh-market 自己的开关实现；两边最终都落到 DSH 的插件启用状态。

### 回执与界面行为

| DSH `ChangeResult` | HTTP | 设置页怎么表现 |
|---|---|---|
| `applied` | 200 `{ok:true, application:'applied'}` | 按钮锁成「正在停用…」，DSH 的 HMR 随即卸载本插件，整个分区消失 |
| `restart-required` | 200 `{ok:true, application:'restart-required', message}` | 按钮恢复可点，下方如实写「停用已保存，重启 DSH 后生效」；前端不自己摘外观 |
| `overridden` | 409 `{ok:false, application:'overridden'}` | 显示被更高优先级配置覆盖，提示去插件市场检查 |
| `failed` / `cancelled` / 其他或带 `result.error` | 502 `{ok:false, error}` | 显示失败原因，插件保持原状，按钮恢复可点 |
| 宿主没有可用的 `pluginManager` | 503 `{ok:false, error}` | 如实提示去插件市场关闭，不偷偷降级成软关 |
| 条目带 `readOnlyReason` | 409 `{ok:false, error}` | 不调用 `setPluginEnabled`，告诉用户去插件市场 |
| 非 POST | 405 | 只允许 POST |
| 请求抛错 / 网络失败 | 500 / 客户端 catch | 显示原因，外观不动 |

客户端 `disablePlugin()` 发 JSON `{}`，按 `res.ok && body.ok === true` 判定成功；
仅 `application === 'restart-required'` 显示「保存待重启」，`applied` 留在「正在停用…」等宿主卸载。

### 前端不再保存启停状态

- 旧键 `localStorage['remielle-dan:enabled']` 退役。`apply()` 启动时 `removeItem`，只清不读；
  留着旧 `'0'` 会让插件重新启用后仍被压暗。仍是同一浏览器存储里的 `remielle-dan:surface-*`、
  壁纸信标与壁纸文件不动，所以重新启用后壁纸与四档底色按原值恢复。
- `createThemeRuntime()` 不再收参数，不暴露 `isEnabled` / `setEnabled`；构造即 `attach()`。
  设置页不再有 `enabled` 分支：壁纸、底色、当前值卡随插件启用常驻，拖放也始终可用。
- 设置页分区样式 `settings.css` 仍独立于生成的 `theme.css`，但现在与插件同生命周期；
  插件停用/卸载时 `ctx.effect` 销毁函数把它与四件一并摘掉。旧的「只摘 theme.css、分区仍站着」状态不存在了。

### 卸下时仍必须四件同进同退

`client.js` 的 `createThemeRuntime()` 仍是**一个运行时对象**：`attach()` 按 1→4 建，`detach()` 按 4→1 拆。
宿主卸下插件时 `dispose()` 走 `detach()`：先 `clearSurfacePct()`，再撤背景层、`BASE_CSS` 的 `<style>`、
`theme.css` 的 `<link>`、`<html data-remielle-dan>`；`settings.css` 的 `<link>` 由另一条 `ctx.effect` 摘。
四件少摘一个都会半脱：

| # | 东西 | 少摘它会怎样 |
|---|---|---|
| 1 | `<html data-remielle-dan>` | token 回原生但全局 patches 仍在：气泡、红字、紫描边残留 |
| 2 | `<link href=/remielle-dan/theme.css>` | `BASE_CSS` 仍强制透明，壁纸却没了 → 整页透底 |
| 3 | `<style>` 里的 `BASE_CSS` | 壁纸层在、底色也在 → 两套背景叠着 |
| 4 | `<div id="remielle-dan-bg">` | `BASE_CSS` 强制透明却没处可画 → 透底 |

整个拆卸在同一个任务里同步跑完；顺序的价值在于将来若中间有人在 `await`，也不会出现半脱的一帧。

### 为什么不让前端模拟停用

前端只知道 DOM 与 localStorage，不知道 profile 里哪一行覆盖让插件启用，也无法阻止宿主下一轮重启继续加载。
旧软开关的 `localStorage` 还是按 origin 各存一份（桌面 `dsh-app://app` 与浏览器 http 互不相通）。
只有走 DSH 的插件管理器，停用才能是全局、可持久、与插件市场一致的动作。
`configForms` 管的是插件配置（改完要重启或重载），也不适合承载启停动作。

### 自报与验证

- 自报不再有 `themeEnabled`（本地开关已经不存在）；仍发 `build`、`hasUseState`、`wallpaper`、
  `surfaces`、`layer`。`BUILD_TAG` 0.4.0；延后 400ms 写日志的逻辑保留给底色变化。
- 宿主冒烟 40 项：覆盖停用路由的 405、无 `pluginManager` 503、`applied`、`restart-required`、
  `overridden`、`failed`、只读条目 409，以及「只停用本插件条目且 enabled=false」。
- 客户端冒烟 82 项：覆盖旧键 `'0'` 不压暗且被清除、按钮文案与 POST 请求、失败/仅保存/网络错/已生效
  四条回执、失败不偷偷卸外观、宿主卸载时四件与 `settings.css` 一起清理、重新启用后按钮恢复且保存值仍在。
- 当前运行页已报 `build:"0.4.0"`、`layer:true`、`hasUseState:true`。
  2026-12-20 作者已在真机上完成从设置页点停用并回插件市场重开的两向验收并确认成功。

## 十一、壁纸可替换（0.3.0）

### 为什么落在数据目录

用户换的图写进 `<DSH_HOME>/remielle-dan/`，不写插件目录。三条理由：

1. **插件目录属于程序。** 本机是 `link:` 安装所以可写；别人用 pnpm 装，插件落在
   `node_modules/.pnpm/dsh-remielle-dan@<版本>/` 里，升一个版本就换目录。写在里面的
   用户图会跟着旧版本一起消失。
2. **发布形态下更糟。** 插件的静态文件在包管理器的 store 里有硬链接，往那儿写用户数据
   等于把「程序目录」和「数据目录」混在一起，升级、重装、清缓存都可能吞掉它。
3. **生态里已有两个先例。** mylife 用 `~/.dsh/mylife/mylife.db`，记忆系统用
   `~/.dsh/dsh-memento/`。用户数据放 DSH 主目录是这里的通行做法。

解析与 `记忆系统/index.mjs:4080-4086` 同口径：`ctx.loader.baseDir` →
`process.env.DSH_HOME` → `~/.dsh`。本机 `~/.dsh` 是指向 `D:\DSH\home` 的 Junction，
三层指向同一物理目录，任一层通就够。

### 存储布局与三条方法

```
<DSH_HOME>/remielle-dan/
  wallpaper.<ext>      ext ∈ jpg | png | webp
  wallpaper.json       { name, bytes, width, height, ext, updatedAt }
```

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/remielle-dan/wallpaper` | 读状态：`{ custom, src, name, bytes, width, height, updatedAt, dir }` |
| POST | 同上 | body `{ dataUrl, name, width, height }`，落盘后回同样的状态 |
| DELETE | 同上 | 清掉用户图，回默认态 |

`src` 在自定义时带 `?v=<updatedAt 毫秒>`：换图后 URL 变化，绕开浏览器对同 URL 的复用。
`dir` 只给设置页显示路径用，**不进自报日志**。

### 三处容易写错的地方

1. **超限不能 `req.destroy()`。** destroy 会把 `res` 一起废掉，前端只看到网络错误，
   看不到那句「图片太大」。正确姿势是标记 `tooLarge`、继续把流入读完、在 `end` 里回 413。
2. **不校验 `Content-Type`。** 桌面端走 Electron 的 IPC 桥接，该 header 是否原样保留
   未经验证。解析不出合法 `dataUrl` 就 400，堵的是同一个口，依赖却少一层。
3. **清理旧文件时要保住刚写的 `.tmp`。** 第一版忘了这一步，清理把临时文件一起删了，
   `rename` 直接 ENOENT。冒烟测试抓到，是 0.3.0 唯一一个真 bug。

### 缩图：三条判据

| 条件 | 动作 |
|---|---|
| `max(w,h) ≤ 2560` 且 `file.size ≤ 8MB` | 原样上传，字节与格式都不动 |
| `max(w,h) > 2560` | 等比缩到最长边 2560，JPEG q0.86，先填 `#071321` |
| `max(w,h) ≤ 2560` 但 `file.size > 8MB` | 保持原尺寸重编码为 JPEG q0.86 |

像素与文件大小是两件事：单纯文件大而像素不多时不该缩小（白丢画质），只需换编码。
垫底色因为 JPEG 没有 alpha，canvas 留空会编成黑块。
2560 与 0.86 取自 `jeweis/dsh-skin-lab` 的 `src/shrink.js`；它那套 8 级降级阶梯不抄——
那是为 localStorage 的 5MB 预算设计的，落盘没有这个预算。

### 拖放是备用通道

桌面端 `<input type="file">` 能否拉起系统对话框没有实证，所以壁纸那块同时接了
`dragOver` / `drop`。三个处理器都 `preventDefault()`：dragOver 不拦就收不到 drop，
顺带挡住 Electron「文件拖进窗口就导航过去」的默认行为。

### 状态住在哪

- **外观**（背景层的图源）：`createThemeRuntime` 的闭包变量 `bgImage`，
  `attach()` 末尾必须补一次 `applyBgImage()`。漏了这句，已换上的用户壁纸会回落成默认插画。
- **UI**（当前壁纸那一行、按钮禁用态）：设置页组件的 `useState`。
- **`setBgImage` 不 `emit()`。** runtime 只管外观；它再存一份 meta，两个来源必然打架。
- **跨窗口的 `storage` 监听放在组件里**，不放 `apply()`：换图要同时更新外观与 UI，
  而 UI 在组件 state 里，`apply()` 够不着。

### 停用插件时

0.4.0 起没有「插件还在、壁纸却不能换」的本地关闭态。插件停用时整个客户端模块与设置分区卸载，
这条路由随宿主半边一起消失；重新启用后组件重新挂载，先按已保存的列表显示状态，再向宿主拉当前壁纸。

### 手工丢图也认

`findWallpaper()` 先看 `wallpaper.json`；没有或文件缺失时 `readdir` 认
`wallpaper.jpg|png|webp`。所以用户把图直接拷进目录、或者把 json 删了，刷新后仍能被认出——
只是名字退成文件名、宽高未知。

### 缓存

| 情形 | Content-Type | 缓存 |
|---|---|---|
| 自定义 | 按真实 ext | `no-cache` + `ETag`，命中 `If-None-Match` 回 304 |
| 默认 | `image/jpeg` | `public, max-age=3600`（0.2.1 的原样） |

自定义图不用 `no-store`：本机环回无所谓，但从 `dsh-remote-web-ui` 远程访问时
每次刷新重传几 MB 是实打实的开销，条件请求走 304 省掉。

### 与 `dsh-wallpaper-engine` 的关系

那个插件走 DSH 的装饰层，本插件自己铺 `#remielle-dan-bg`（`z-index:-1`），
两者互不知道对方。同时装可能出现两层壁纸。已知边界，本版不处理。

## 十二、壁纸与可读底的分工（0.3.5）

0.1.5 为了“壁纸透上来”把 `--dsw-alias-bg-base` 设成了 `transparent`。副作用是：
所有**没有自绘底色**的主区页面、右栏停靠面和浮层都直接坐在壁纸上——浅色字压亮壁纸时
读不清。0.3.5 不再让“壁纸可见”和“字可读”共用一个透明 token，而是把职责拆开：

- **壁纸由外壳与留白显式展示**：这些元素在 `patches.css` 里单独设透明。
- **内容表面各自提供可读底**：仍然只改背景颜色，不用全局 `opacity`，也不拿
  `backdrop-filter` 改停靠结构；浮窗、分栏的位置和尺寸继续由 DSH 排版。

### 分工表

| 区域 | 谁负责底 | 选择器 / 依据 | 默认档位 |
|---|---|---|---|
| 窗口外壳 | 不画底，壁纸透出 | `div:has(> [data-shell-bottom])`；`AppFrame.tsx:348` 的 bottomRow 是 frame 直接子节点 | 透明 |
| 中栏 / 右栏轨道 | 不画底，壁纸透出 | frame 的直接子 div 中，包含 `[data-global-panel]`、`[data-conversation-content]` 或 `[data-sidebar-right-panel]` 的那个；对应 `AppFrame.module.css` 的 `.centerCol` / `.rightbarCol`（Windows / darwin 会铺 bg-base） | 透明 |
| 主区共享页面容器 | 连续可读底 | `[data-global-panel]`；`AppFrame.tsx:61`，`panelId !== null` 时出现，包住所有注册到主区的页面 | main 86% |
| 会话根 / 欢迎页留白 | 不画底，壁纸透出 | `[data-phase]:has([data-conversation-content])`；`ConversationRoot.module.css:7` 的 `.root`，`ConversationMainPanel.tsx:38` 挂 `data-phase` | 透明 |
| 会话标题栏 / 欢迎标题 | 局部可读底 | 活跃会话的标题栏与 HeroShell 的标记 | side 78% |
| 聊天消息板 | 可读底 + 派生板内气泡透明度 | `[data-chat-flow]:not([data-step-process-content])`；`ChatView.tsx:244` 的 `.column`；同规则派生 `--remielle-bubble-alpha` | side 78%（默认气泡自身 62%） |
| 板外待发送队列 | 沿用 html 回退 62% | `QueueDock.tsx:350` 在消息板外生成 `data-submission-echo`，无板祖先 | 62% |
| 输入卡 | 可读底 | `[data-composer-card]` + `--dsw-specific-input-major`；`InputBar.tsx:462` | input 90% |
| 右栏停靠 / 开始页 | 可读底 | `[data-sidebar-right-panel]` 上重设 `--dsw-alias-bg-base`；dockkit 的 `.tabHost:not(.float)` / `.emptyTabHost` 已经读它（`dockkit.module.css:170-173`） | side 78% |
| 右栏浮窗 | 可读底 | `[data-dockkit-float]`；`TabLayout.tsx:90` 的 section，DSH 原本读 `--dsw-alias-bg-layer-2` | overlay 94% |
| 设置 / 模态 / 账号全屏 / 抽屉 | 可读底 | `[data-shortcut-modal="settings"]`（`SettingsRoot.tsx:77`）、`[role="dialog"][aria-modal="true"]`（`Modal.tsx:65-67`）、`[data-shortcut-modal="platform"]`（`PlatformOverlay.tsx:85`）、`[data-shortcut-modal="sidebar"]`（`SidebarRoot.tsx:291`） | overlay 94% |
| 菜单 / 自绘 popover | 可读底 | `--dsw-menu-surface-fill`（`MenuSurface.module.css:26` 的 `.material`）与 `--dsw-specific-menu`（GoalBar / QueueDock / TodoPanel / HoverCard 等） | overlay 94% |
| 左栏（常驻） | 保留通透 | `--dsw-specific-sidebar-fill`（0.42）；AppFrame 的 `.sidebarCol` 与 `SidebarRoot` 的 `.root` 都读它 | 42% |

### 为什么不是另一种写法

- **不能用全局 `opacity`**：它会把停靠结构、弹层和文字一起变淡，而且会创建新的层叠上下文，
  把浮窗与分栏的层序交给主题而不是 DSH。
- **不能用 `backdrop-filter` 给停靠面“补”底**：停靠/分栏的几何与层序是 DSH 的职责；
  主题只该画背景颜色。浮窗和菜单原有的模糊是 DSH 自己的材质，不动它。
- **不能只改 `--dsw-alias-bg-base`**：它同时被 frame、centerCol、会话根、dockkit 和若干
  内部组件读取。只改 token 会二选一：要么壁纸全被盖住，要么某些区域仍然透明。
  所以 token 负责“可读底”，元素规则负责“哪里透出壁纸”。
- **自动化任务与任务看板的根容器负责绘制底色**：两者本身读取 `--dsw-alias-bg-base`，
  共享容器让它们直接绘制。看板内框透出同一层底，详情与浮层仍可单独着色。

### 数值与护栏

`skin.css` 维护四档默认值：main 86% / side 78% / input 90% / overlay 94%，色相统一为
`rgb(8, 15, 28)`；alpha 拆成 `--remielle-surface-*-alpha`，默认值放在 `var()` 的回退里，
设置页四行滑块写同一组变量（详见第九节）。side 档还经消息板规则派生板内气泡透明度：
`--remielle-bubble-alpha = 0.1364 / max(0.1364, 1 - side-alpha)`，默认 78% → 62%，
合成 `min(1, B + 0.1364)`；过程组与板外队列各自固定/回退 62%。弱色 token 同步提亮：
`label-tertiary` 由 `#8997A7` 改为 `#AEBECD`，`label-caption` 改为 `#A3B3C4`；
旧的 tertiary 在纯白壁纸 + side 档只有 3.3:1。

`scripts/check-contrast.mjs` 的亮底组把这些背景叠在 `#ffffff` 上算 WCAG 比值，
覆盖主区 / 右栏 / 聊天板 / 浮层 / 输入卡的主字、说明字、次级字、快捷键与红字。
结构检查另要求四档 surface 都带可被滑块覆盖的 alpha 回退，且四个 alpha 变量
不许声明进 token 块（否则 body 那份会盖掉覆盖）。`scripts/test-contrast-guard.mjs`
除了原有四个亮底负例（主区过透、弱色回退、输入卡过透、删掉 side 底），
再加两个负例：把 surface 写死成不可覆盖的颜色、把 alpha 声明进 token 块。
主区对比度检查实际使用的 `--dsw-alias-bg-base`。

### 仍未人工验收

静态检查能证明“叠色后的比值”，证明不了“好看”与“分层是否合理”。需要实机看：
Windows 外壳与中栏的壁纸留白、右栏停靠 / 开始页 / 浮窗 / 全屏 / 折叠、
主区插件页与任务页的滚动标题栏、设置 / 菜单 / 账号全屏、以及新会话与已有会话的
输入区、宿主亮色壁纸与纯白底对照。

底色不透明度还要在真机上拖一遍：四行分别到 0 / 100 / 中值，看右侧百分比与界面同步、
右栏与聊天板是否共用 side、输入卡与浮层是否各走各的、停用插件再回插件市场启用与刷新后值是否保留、
「恢复默认」是否一次回四项并清键；时间线设置页主按钮在主内容区 0% 时是否仍清楚。
假 DOM 冒烟只能证明状态与清理逻辑，证明不了观感与真实 `storage` / 渲染时序。
详见 `README.md` 的「已知边界」。
