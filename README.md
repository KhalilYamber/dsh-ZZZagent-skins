# dsh-remielle-dan

Remielle Dan — 一个**自建的 DSH Web 主题插件**。

不依赖皮肤中心，不用在设置里点"应用"：装进 profile，重启，DSH 就是这个样子。

**当前状态**（0.4.1，2026-12-29）：0.4.1 修正对 DSH 0.4.0 的兼容声明——
`engines.dsh` 改为 `^0.4.0-rc.1`（支持窗口 `>=0.4.0-rc.1 <0.5.0-0`，含 0.4.x 预发布），
并由 `scripts/test-dsh-compat.mjs` 守住；旧声明 `>=0.2.2-rc.5 <0.3.0` 会被 DSH 0.4.0-rc.1
的兼容性检查拒绝并跳过整个插件。外观与交互沿用 0.4.0。

0.4.0 把开关收成一种——**插件启用期间主题外观始终生效**；
设置页顶部只有一个「停用 Remielle Dan 插件」按钮，经 DSH 的 `pluginManager` 停用整个插件，
与插件市场的开关读写同一份宿主状态。旧的浏览器本地外观软开关与 `remielle-dan:enabled` 已退役。
外观沿用一并纳入 0.4.0 的 0.3.5 工作树改动：`--dsw-alias-bg-base` 是 86% 的深蓝灰可读底，壁纸由外壳、聊天留白与欢迎页留白
显式展示；右栏 / 聊天板 78%、输入卡 90%、设置与菜单等浮层 94%。设置页「底色不透明度」
四行滑块 0–100%、步进 1%，默认 86 / 78 / 90 / 94%，按组持久化，可一键恢复默认；
插件停用或卸载时四档覆盖随外观一起摘掉，重新启用后按已保存值复原。板内用户气泡跟随
「右栏与聊天消息板」滑块派生（默认 78% 对应气泡自身 62%、叠加 91.64%）。

**发布状态**（2026-12-29 核对）：

- **GitHub Release 通道**：`v0.4.1` Release 附预构建包 `dsh-remielle-dan-0.4.1.tgz`，
  兼容 DSH `^0.4.0-rc.1`；摘要与校验值见 `RELEASING.md`。
- **插件市场目录**：`awesome-dsh-plugin` 的 `KhalilYamber__dsh-ZZZagent-skins.yml`
  条目 `tarball` 指向 `v0.4.1` 的预构建包；更新 PR
  [#27872](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27872)
  已提交，待维护者合并并重建索引后生效。
- **npm 通道尚未启用**：`dsh-remielle-dan` 没有首次发布到 npm，公开目录里的 `npm` 与
  `version` 字段为空；安装本插件请走插件市场或下面的 GitHub 地址。npm 首次发布与
  Trusted Publisher 登记步骤见 `RELEASING.md`。

- **主题底座与背景图**：深蓝玻璃、壁纸铺到窗口最底、侧栏透出画。
  **壁纸显示由外壳承担**：窗口外壳、聊天页外围、欢迎页留白显式透明；
  页面、停靠面、消息板、输入卡和浮层各自用可读底接住文字。会话标题栏和欢迎标题也有局部底色。
- **壁纸可换**：设置页「壁纸」那一行点「选择壁纸…」选一张本机图片（JPEG / PNG / WebP），
  也可以直接把图拖进那一块；点完当场换、F5 仍在、「恢复默认壁纸」一键退回插画。
  超过 2560 像素的图会自动缩小，并告诉你前后尺寸。
  图落在 `<DSH_HOME>/remielle-dan/`（本机为 `D:\DSH\home\remielle-dan\`），
  不写进插件目录、不进 git；桌面端与浏览器端共用同一份，
  手工把图拷进那个目录、甚至删掉 json 也能被认出来。
- **消息板（默认 78%）**：底画在消息流本身 `[data-chat-flow]` 上，只包消息、不包输入卡；
  1px 青描边、圆角 20，**背景不模糊**（透明，不是毛玻璃）。AI 一轮回复读作一整片，
  行间不露亮缝；它不是逐轮画的框——DSH 原生没有「轮容器」。
  板外是完整的壁纸（会话根透明），板上默认仍留 22% 的透图；百分比可由设置页
  「右栏与聊天消息板」滑块调整，板内用户气泡也跟随这一档。
- **用户消息气泡**：独立圆角气泡，宽度贴着字；`/plan` 之后的回显也接住了。
  底色与过程组一起换成更深的蓝黑。板内普通气泡与待发送回显的透明度由消息板规则
  按 side 滑块派生：合成不透明度 `min(1, B + 0.1364)`，气泡自身
  `0.1364 / max(0.1364, 1 - B)`；默认 78% 对应气泡自身 62%（叠加 91.64%），
  90% 起为实色并由既有描边区分。板外队列沿用 62% 回退。
- **过程组**：一轮里的工具调用、搜索、思考被包进**同一块半透明圆角深底**（2026-11-27 起），
  组内的灰色辅助文字用提亮后的 `label-tertiary` / `label-secondary`；
  块底仍能看见壁纸，固定 62%，不随消息板滑块变化。轮尾那行「已完成，用时…」不在组里，
  只提亮、不套底。
- **输入区**：文字与光标鲜红 `#FF4D4D`，卡片 1px 紫细边、圆角 20、无光晕、无模糊；
  卡片底默认 90%，亮壁纸上的红字与占位字仍有 4.5:1；百分比可由设置页「输入卡」滑块调整。
- **底色不透明度可调**：设置页「壁纸」下面是「底色不透明度」卡：主内容区、右栏与聊天消息板、
  输入卡、菜单与弹窗四行，原生范围滑块 0–100%、步进 1%，行尾显示当前百分比。
  默认 86 / 78 / 90 / 94%，0% 完全透明，100% 为实色。每行小图左侧显示原壁纸，右侧即时显示
  该组底色叠在壁纸上的效果。主内容区涵盖插件页、自动化任务、任务看板等页面。
  四组分别记在 `localStorage` 的 `remielle-dan:surface-*` 里，两个窗口可以同时调不同的组；
  「恢复默认」一次还原四项并清掉四组存储。右栏与聊天消息板共用 side 这一档，
  所以原来「消息板底」那行只读值现在由这行滑块的百分比代替；「右栏与聊天消息板」
  行下方写着「用户气泡随聊天消息板调节」，该滑块同时驱动板与板内气泡。
- **设置页 + 单一关闭**：DSH 官方设置里「Remielle Dan」分区（`settings.section` 槽，id `remielle-dan`）。
  0.3.1 起整栏照官方设置页重做：标题 16px、卡片 + 行、36px 圆角按钮，
  与「账号与余额」「模型」两页同一条视觉线。分区样式是单独一份 `settings.css`、**常驻**，
  与主题同在一份插件生命周期里。顶部显示「插件状态 · 运行中（Remielle Dan）」与
  「停用 Remielle Dan 插件」按钮：点一下停用的是整个插件，外观、壁纸、后台路由与这一栏一起退场，
  界面回到 DSH 原生外观；以后到插件市场的「已安装」里重新开启 `dsh-remielle-dan`。
  已保存的壁纸与底色数值不会丢。下面是「壁纸」卡、「底色不透明度」卡与一行只读
  当前值（输入文字颜色；原来的「消息板底」只读行已由「右栏与聊天消息板」滑块代替，
  「用户气泡透明度」只读行改为该滑块下的「用户气泡随聊天消息板调节」说明）。
  右下角的气泡透明度浮窗早已删除；板内气泡自身透明度由消息板规则按 side 滑块派生，
  板外队列与过程组各自沿用 62%。
  设置窗、模态、菜单、账号全屏层与侧栏抽屉共用 overlay 档（默认 94%，
  可由「菜单与弹窗」滑块调整）。

「一轮一纸」的旧实验（给每轮画一张绝对定位的纸）已整段删除，定位过程与结论见
`SNAPSHOT-一轮一纸-20261123.md`。

## 为什么是插件，不是皮肤

DSH 本体只认插件。"皮肤"（`skin.json` + 皮肤中心）是第三方插件
`@linxin666/dsh-client-ui-skin-center` 定义的一套格式——用它就等于依附它。

本项目最初做的是一套皮肤，后来整体转成插件：样式和素材原样搬过来，只换注入方式。
皮肤形态已退役，仓库里不再安装任何皮肤。

## 目录

```
package.json          插件清单：main=host.js，exports 带 ./client，dsh.client.immediately=true
cordis.patch.yml      bundle patch：往宿主插件树插一行 remielle-dan-theme
host.js               宿主半边：六条路由（样式表、分区样式、当前壁纸、壁纸状态与换图、
                      停用整个插件、自报日志）；换上的壁纸落在 <DSH_HOME>/remielle-dan/，不进仓库
client.js             浏览器半边：打标记 → 挂样式 → 铺背景层 → 向官方设置页注册 Remielle Dan 分区
                      （按钮经宿主停用整个插件；对聊天区只读不写：不插节点、不挂 class、不装观察器）
styles/theme.css       运行时样式，**生成产物**（勿手改；跑 scripts/build-theme-css.mjs 重生成）
scripts/build-theme-css.mjs  生成 theme.css 的脚本：改完源文件跑它
scripts/smoke-host-wallpaper.mjs    冒烟：宿主半边（假 webServer + 真 HTTP，40 项断言）
scripts/smoke-client-wallpaper.mjs  冒烟：浏览器半边（假 DOM + 假 React，82 项断言）

zzz-remielle-dan/     源文件与素材（不是可安装的皮肤，别往皮肤中心放）
  skin.css               token 源文件
  patches.css            DOM 质感源文件
  settings.css           设置页分区样式；由 host.js 直发，插件停用时随模块一起卸载
  assets/                背景图（host.js 直接读这里）
  skin.json              上游皮肤的退役清单；保留是因为它承载 attribution（权利归属）。
                         不要装回皮肤中心，也不要恢复成可加载形态

LICENSE               BSD-3-Clause（含上游版权行与本项目衍生版权行）
NOTICE                来源与授权溯源，含受限素材的处置约定
RELEASING.md          发布与上架：GitHub Release 预构建包通道、npm 首次发布与 Trusted Publisher
AGENTS.md             工作规则：目录职责、改动边界、验证方式
ARCHITECTURE.md       插件结构、加载链路、token 为什么写两遍
CHANGELOG.md          变更记录
SNAPSHOT-一轮一纸-20261123.md  一次失败实验的定位全过程与结论（已解决，留作参照）
.gitignore / .gitattributes
```

`claude-progress.md` 与 `feature_list.json` 属本地工程面，刻意不进版本库。

## 怎么装

### 从插件市场（GitHub Release 包）

在 DSH 插件市场打开本条目安装。目录名是 `KhalilYamber/dsh-ZZZagent-skins`，分类 `theme`；
市场读到的是 v0.4.1 Release 上的预构建 tgz，不依赖 npm。

### 从 GitHub tag

```sh
dsh plugin --profile <profile> add github:KhalilYamber/dsh-ZZZagent-skins#v0.4.1
```

`<profile>` 填你现在用的那个，就是 `~/.dsh/profiles/` 下的目录名。

装完 **重启 DSH**（插件在启动时装载，与皮肤不同）。插画壁纸随包一起装好，不需要另外下载：
没有设置过自定义壁纸时，背景就是仓库里那张默认图。

**本机开发**用链接安装，改代码即时生效（仍需重启）：

1. `~/.dsh/profiles/<profile>/package.json` 的 `dependencies` 加
   `"dsh-remielle-dan": "link:<本仓库路径>"`
2. 同一文件的 `dsh.profile.bundles` 加 `"dsh-remielle-dan"`

## 怎么卸

删掉 `bundles` 里那一行 → 重启。

想连依赖一起清掉，再删 `dependencies` 里那条，然后在 profile 目录跑一次 `pnpm install`。

## 开关：停用整个插件

设置 → **Remielle Dan** → 「停用 Remielle Dan 插件」。按钮向宿主发 `POST /remielle-dan/disable`，
宿主找到本插件条目后调用 DSH `pluginManager.setPluginEnabled(entryId, false)`；与插件市场拨灭
`dsh-remielle-dan` 读写同一份宿主状态。0.4.0 起只有这一种关闭。

- **启用期间外观始终生效**：没有「插件还跑着、只关外观」的中间态；壁纸、底色滑块、当前值卡都在。
- **停用即整体退场**：背景层、`theme.css`、`settings.css`、四档 `--remielle-surface-*-alpha`
  覆盖、后台路由与设置页分区一起消失。当前带 HMR 的 DSH 会当场卸载；若宿主只保存了停用状态，
  按钮下方会如实提示重启后生效。
- **重新启用**：插件市场 →「已安装」→ 打开 `dsh-remielle-dan`。插件重新加载后主题立即生效，
  已保存的自定义壁纸与底色数值仍在。
- **旧键退役**：`remielle-dan:enabled` 不再读取，启动时清除旧值。桌面端与浏览器端不再各记一份
  启停状态；启停只由宿主决定。
- 想连依赖一起删掉，走上面的「怎么卸」。

## 怎么改

| 想改什么 | 改哪里 |
|---|---|
| 颜色、透明度、玻璃质感 | 改源：`zzz-remielle-dan/skin.css` 或 `patches.css` → 跑 `node scripts/build-theme-css.mjs`（`theme.css` 是生成产物，手改会被覆盖） |
| 设置页那一栏的样子（卡片、按钮、字号） | 改 `zzz-remielle-dan/settings.css`，**不用重启**（路由 `no-store`，刷新即可）。它随插件生命周期常驻，停用插件时一起卸下 |
| 默认壁纸（用户没换过时显示的那张） | 替换 `zzz-remielle-dan/assets/remielle-dan-art.jpg` |
| 用户已经换过壁纸，想再换 | 设置页「壁纸」那一行 →「选择壁纸…」；或者把图拷进 `<DSH_HOME>/remielle-dan/`，命名成 `wallpaper.jpg`（也认 png / webp），刷新即生效 |
| 缩图的门槛 | `client.js` 顶部 `MAX_EDGE`（2560）、`JPEG_QUALITY`（0.86）、`MAX_ORIGINAL_BYTES`（8MB） |
| 应用底板（压暗壁纸的主因） | `skin.css` 的 `--dsw-alias-bg-base`（现 `var(--remielle-surface-main)`，默认 86%，设置页「主内容区」滑块可调 0–100%）。外壳的 frame / 中栏 / 会话根在 `patches.css` 里单独设透明，壁纸才能透出来；改这一档要同时看 `--remielle-surface-*` 四档 |
| 四档共享可读底 | `skin.css` 的 `--remielle-surface-main/side/input/overlay`（默认 86 / 78 / 90 / 94%），颜色固定 `rgb(8,15,28)`，alpha 由 `--remielle-surface-*-alpha` 覆盖。设置页「底色不透明度」四行滑块按组写 `localStorage` 的 `remielle-dan:surface-*`，0 与 100 都合法；改默认值要同时改 `skin.css` 的 `var()` 回退与 `client.js` 的 `SURFACE_GROUPS.defaultPct`，再跑护栏 |
| 侧栏底色 | `skin.css` 的 `--dsw-specific-sidebar-fill`（现 `rgba(17,25,39,0.42)`；0.2.1 从 `0.10` 调上来）。注意它同时画 Windows 标题栏条、任务页信息框、轨迹表头、拖拽预览，改一个全变；窗口底那一层已在 `patches.css` 单独撤掉。抽屉形态另用 overlay 档，见 `[data-shortcut-modal="sidebar"]` |
| 背景遮罩（壁纸上的「纱」） | `skin.css` 的三个变量 `--remielle-veil-top/mid/bot`（现为全透明 = 不要纱；原值是 `rgba(7,19,33,0.28 / 0.22 / 0.32)`）。`client.js` 只负责读它们，兜底值仍是原值 |
| 背景位置 | `client.js` 里 `background-position`（插件形态可以控，皮肤形态不能） |
| 输入框底色透明度 | 设置页「输入卡」滑块（默认 90%，写 `--remielle-surface-input-alpha`）；`skin.css` 的 `--dsw-specific-input-major` 仍读 `var(--remielle-surface-input)`，0.1.1 曾是 0.32，0.1.4 调回偏实 |
| 输入区文字 / 光标颜色 | `skin.css` 的 `--remielle-input-color`（现 `#FF4D4D`，2026-11-23 起），`patches.css` 的 `[data-composer-card]` 读它。亮底护栏会拿它与输入卡底配对 |
| 输入框描边 / 圆角 | `patches.css` 里 `[data-composer-card]` 的 `border`（`1px`，0.2.1 起没有光晕）与 `border-radius`（`20px`）；投影走 `--dsw-shadow-lv2` |
| 输入框背后那道暗带 | 已删除。原规则在 `patches.css` 的 `composerSeat:before`（保留注释说明为什么删） |
| 消息气泡 | `patches.css` 里 `[data-message-bubble]` 那条（气泡本体）；没有内层气泡的 pending 回显走 `:not(:has([data-message-bubble]))` 那条兜底。底色是更深的蓝黑 `rgba(8,15,28,var(--remielle-bubble-alpha, 0.62))`；板内值由消息板规则按 side 滑块派生（默认 78% → 气泡自身 62%，合成 91.64%），板外队列沿用 html 上的 62% 回退 |
| 消息板底色 | `patches.css` 里 `[data-chat-flow]:not([data-step-process-content])` 的 `background-color`（读 `var(--remielle-surface-side)`，默认 78%，设置页「右栏与聊天消息板」滑块可调）；同一条规则还派生 `--remielle-bubble-alpha`（唯一派生位置），供板内气泡与回显继承。正文区外壳 `[data-conversation-region="chat"]` 与会话根是 `transparent`，壁纸在板外留白里显示，不要在那两层上底 |
| 浮层底色 | 设置窗 / 模态 / 账号全屏层 / 侧栏抽屉由 `patches.css` 的 `:is([data-shortcut-modal="settings"], [data-shortcut-modal="platform"], [data-shortcut-modal="sidebar"], [role="dialog"][aria-modal="true"])` 落到 overlay 档（默认 94%，设置页「菜单与弹窗」滑块可调）；菜单走 `--dsw-menu-surface-fill` 与 `--dsw-specific-menu`；右栏浮窗走 `[data-dockkit-float]` |
| 过程组那块底 | `patches.css` 里 `[data-step-process]` 那条：底色固定 62% 的深蓝黑，不随消息板滑块变化；组内两个灰字 token 也在同一处覆盖。轮尾与过程头只有提亮，见 `:is([data-chat-flow-kind="turn-tail"], [data-chat-flow-kind="turn-process"])` 那条 |

## 已知边界

- **壁纸的显示面积是显式的**：窗口外壳、中栏、会话根、欢迎页留白在 `patches.css` 里
  设成透明；主区页面容器、右栏停靠面、聊天板、输入卡和浮层各自提供可读底。
  默认值：右侧栏 / 开始页 / 聊天板 = 78%，主区 = 86%，输入卡 = 90%，浮层 = 94%；
  这些是背景颜色的透明度，不是全局 `opacity`，停靠与分栏布局仍由 DSH 负责。
- **底色不透明度四档可调**：设置页「底色不透明度」四行滑块写的是
  `--remielle-surface-*-alpha`，不改颜色、不改布局；默认 86 / 78 / 90 / 94%，
  0% 完全透明、100% 实色，按组存 `remielle-dan:surface-*`。0% 是用户主动选择，
  可能让文字失去可读底——护栏只校验默认值，不把用户拖动后的值当坏配色。
  插件停用或卸载时，写在 `<html>` 上的四个覆盖会随外观一起摘掉。
- **时间线主按钮的字色是固定的**：DSH 的 `.dsh-timeline .timeline-primary` 把
  `--dsw-alias-bg-base` 当前景色；主题在 `patches.css` 改成 `--dsw-alias-label-primary-inverted`，
  所以「主内容区」拖到 0% 时按钮文字仍能看清。
- **一轮回复的形状来自消息板的底，不是来自气泡**：DSH 原生没有包住一轮的容器，
  AI 回复是一排同级行，行间 4 / 12 / 16px 的缝靠板的底才看不见。
  0.2.1 起由 `[data-chat-flow]:not([data-step-process-content])` 提供这层底；
  这个属性在组内容层也有一份，所以必须排除。
  「一轮一纸」的旧实验已整段删除，过程记在 `SNAPSHOT-一轮一纸-20261123.md`。
- **已实测**：装载、路由、token 覆盖、背景层、用户气泡、输入区改色与红字在真机上验过；
  0.2.1 的消息板与三处形状改动已在真机确认（2026-11-25）；0.3.1 的设置页观感作者已看过，
  **壁纸的桌面端文件对话框仍未验证**。0.2.0–0.3.x 的本地外观软开关曾于 2026-11-24 在真机翻转验证，
  该机制已在 0.4.0 退役。
  0.4.0 的单一停用机制跑过两边冒烟（宿主 40 项、浏览器假 DOM 82 项，全过）：设置页按钮、
  宿主路由对 `pluginManager` 的调用与各回执、失败不偷偷卸外观、宿主卸载时四件与 `settings.css`
  一并清理、重新启用后保存值恢复。**2026-12-20 作者在重启后的真机上亲手完成
  「设置页停用 → 回插件市场重开」两向验收并确认成功**。
  0.3.5 的亮底组只做了静态对比度与生成链路验证（纯白最坏情况），
  「底色不透明度」在假 DOM 里验过四组独立、0/100、重开、恢复默认与开关清理；
  用户气泡跟随消息板在真实 Chromium 里用生成样式核过五档表、板内回显、
  板外队列 / 过程组固定 62%、四滑块与随动说明，并用已保存的 side=50 重开验证气泡恢复。
  **桌面端实拖四行滑块、跨窗口同时调节，以及 Windows 外壳 / 中栏、右栏停靠与浮窗、
  设置与菜单的实机观感仍待验收**。
  唯一没验的是「DSH 升级之后还能不能用」——这件事只能升级时才知道。
- **停用后设置页那一栏随之消失**：0.4.0 起 `settings.css` 与 `theme.css` 同在一份插件生命周期里；
  宿主卸载本插件时，`client.js` 的销毁函数把两者与四档 alpha 覆盖一并摘掉。重新启用后分区与样式
  重新加载。插件没有「外观已关但分区还在」的状态。
  分区仍依赖 `settings.section` 槽，DSH 升级后可能失配；断了只是少一个分区，主题不受影响。
- **比皮肤脆**：皮肤中心是一层适配，帮使用者挡了宿主改版；插件直接贴着页面结构写，
  DSH 升级后可能失配。已知耦合点集中在 `[data-composer-card]` 与
  `--dsw-elevation-stroke-color`（见 `AGENTS.md`）。
- **壁纸存在数据目录，不随插件走**：换上的图落在 `<DSH_HOME>/remielle-dan/`，
  升级或重装插件不会动它，换一台机器也不会带走。桌面端与浏览器端读的是同一个文件，
  但各自要刷新一次才看得见对方换的图——跨窗口靠 `localStorage` 的
  `remielle-dan:wallpaper` 信标，跨 origin 收不到。
- **同时装 `dsh-wallpaper-engine` 可能叠两层壁纸**：本插件自己铺
  `#remielle-dan-bg`（`z-index:-1`），那个插件走 DSH 的装饰层，两者互不知道对方。
  本版不处理。
- **不能再当皮肤用**：不要把这套东西放进 `~/.dsh/skins`，也不要恢复 `skin.json`。
  皮肤形态已退役，同时启用两套会打架。

## 许可

代码 BSD 3-Clause，上游版权 `Copyright (c) 2026, zhu1090093659`。

**背景插画是《绝区零》素材，不在此许可范围内。** 作者知情选择保留，权利归属写在
`NOTICE` 第 2.1 节，以及源文件 `zzz-remielle-dan/skin.json` 的 `attribution` 字段中——
这是风险接受，不是授权取得。详见 [NOTICE](NOTICE)。

## 上游

- 仓库：https://github.com/zhu1090093659/dsh-skins
- 路径：`skins/summer-liquid-glass/`，版本 `0.1.0`
- 关系：本项目的 `styles/theme.css` 与 `patches.css` 由上游皮肤样式改造而来
