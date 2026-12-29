# 发布与上架

本项目有两条对外分发通道：

- **GitHub Release 预构建包**：插件市场可读，不需要 npm。**0.4.1 当前走这条，已上架。**
- **npm**：自动发布走 GitHub Actions + Trusted Publishing（OIDC），仓库里不存任何 npm token。**本项目尚未完成首次发布，这条通道还没启用。**

## 当前状态（2026-12-29 核对）

- GitHub Release [`v0.4.1`](https://github.com/KhalilYamber/dsh-ZZZagent-skins/releases/tag/v0.4.1) 已发布，附件 `dsh-remielle-dan-0.4.1.tgz`，854,712 字节，SHA-256 `AB3CC36DE7BF28A7EC796AD8660998FDF68E3CC71CAD82B9742A73C0CA04DF0B`。该包修正 `engines.dsh` 为 `^0.4.0-rc.1`，兼容 DSH 0.4.x。
- `awesome-dsh-plugin` 的 `KhalilYamber__dsh-ZZZagent-skins.yml` 条目 `tarball` 已更新指向 v0.4.1 的预构建包，更新 PR [#27872](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27872) 已提交；待维护者合并并重建索引后，插件市场才会切到 0.4.1。
- 历史：GitHub Release `v0.4.0`（2026-12-20，854,069 字节，SHA-256 `DF2E0B68AAB7944E2D9389574139132EDF1A94F9E15F6537E6E0BD4BDDFBBEC7`）的包内 `engines.dsh` 仍为旧声明 `>=0.2.2-rc.5 <0.3.0`，会被 DSH 0.4.x 拒绝；0.4.1 是包含兼容修复的新版本。此前条目更新 PR [#24878](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24878) 于 2026-12-20 合并。
- npm 上还没有 `dsh-remielle-dan`：公开目录的 `npm` / `version` 字段为空。打 tag 触发的 `Release to npm` 在最后一步会因 E404 失败，直到完成下面的首次手动发布与 Trusted Publisher 登记。

## GitHub Release + 插件市场（0.4.0 使用的通道）

1. 改好 `package.json` 的 `version` 与 `CHANGELOG.md`，跑发布前检查（`check-contrast.mjs`、`test-contrast-guard.mjs`、两边冒烟、`npm pack --dry-run`），提交并推送代码，打 tag `vX.Y.Z`、推送 tag，创建 GitHub Release。
2. 打预构建包，**打包产物不留在仓库**：

   ```sh
   npm pack --pack-destination <临时目录>
   gh release upload vX.Y.Z <临时目录>/dsh-remielle-dan-X.Y.Z.tgz -R KhalilYamber/dsh-ZZZagent-skins
   ```

   从 Release 下载地址重新下载，核对大小与 SHA-256 后再更新目录。
3. 更新插件市场目录里**自己的条目** `data/plugins/KhalilYamber__dsh-ZZZagent-skins.yml`：把 `tarball` 改成钉住 tag 的 GitHub Release 附件地址。

   ```yaml
   tarball: https://github.com/KhalilYamber/dsh-ZZZagent-skins/releases/download/vX.Y.Z/dsh-remielle-dan-X.Y.Z.tgz
   ```

   只改自己的条目，不要手改生成的 README。向 `awesome-dsh-plugin/awesome-dsh-plugin` 提 PR；等维护者合并、目录夜间构建重建后，插件市场的条目才会切到新包。更新依赖预构建 tgz 的条目时不要用 `latest/download/带版本号的文件名`（下次发版会 404），要钉 tag。
4. 0.4.0 的实际记录：PR #24878 于 2026-12-20 合并，2026-12-21 的目录构建已把 `tarball` 切到 v0.4.0；目录里 `npm` / `version` 仍为空是 GitHub-only 条目的正常状态，安装地址以 `tarball` 为准。0.4.1 的实际记录（2026-12-29）：Release 与预构建包已发布，`tarball` 条目更新 PR #27872 已提交。

**这个通道不需要 npm 登录，也不会产 npm 的 `dsh-remielle-dan@0.4.1` 包。** 别人在 npm 上查不到它，安装应走插件市场或 GitHub tag。

## npm 自动发布（Trusted Publishing，当前尚未启用）

### 为什么第一次必须手动

npm 的 trusted publisher 只能挂在**已存在**的包上：包还没有，就没有那个设置页，OIDC 也就没有可信任的对象。所以首发必须手动一次，之后才全自动。

### 一次性设置（三步）

#### 1. 手动首发

在本仓库根目录：

```sh
npm login
npm publish --access public
```

会要求输入一次性验证码（2FA）。这一步发出的就是当前 `package.json` 里的版本。本次 npm 首次发布尚未执行。

#### 2. 登记 trusted publisher

打开 `https://www.npmjs.com/package/dsh-remielle-dan/access`，在 **Trusted Publisher** 里选 **GitHub Actions**，填：

| 字段 | 值 |
|---|---|
| Organization or user | `KhalilYamber` |
| Repository | `dsh-ZZZagent-skins` |
| Workflow filename | `release.yml` |
| Environment | 留空 |

#### 3. 验证

升一个版本（见下），打 tag 推上去，看 Actions 里 `Release to npm` 是否成功。当前失败的 run 是 `50598275881`（2026-12-20，v0.4.0）与 `52479246744`（2026-12-29，v0.4.1）；均在最后一步 `npm publish` 因首包 E404 失败，完成上面两步后可重跑。

### 之后每次发版

1. 改 `package.json` 的 `version` 与 `CHANGELOG.md`。
2. 提交。
3. 打 tag 并推：

   ```sh
   git tag v0.4.1
   git push origin main v0.4.1
   ```

`Release to npm` 会自动跑：校验 tag 与版本一致 → 列一遍包内容并检查没有私人文件 → `npm publish --provenance --access public`。

### 失败时

- **`tag 与 package.json 版本不一致`**：先改 `version` 再打 tag。
- **`包里出现了非发布文件`**：`package.json` 的 `files` 白名单被改坏了，回去收窄。
- **`403` / `EOTP`**：说明 trusted publisher 没登记好，或用的不是 OIDC 通道。回到第 2 步核对三个字段。
- **`You cannot publish over the previously published versions`**：这个版本号已经发过了，升版本号。
- **`E404` on `PUT https://registry.npmjs.org/dsh-remielle-dan`**：包在 npm 上还不存在，OIDC 无法创建首包；先走上面的「首次手动发布」，不是改工作流或加 token。

## 与插件市场的关系（2026-12-22 核对）

- **npm 通道**：已发布到 npm 的条目，目录构建会带 npm 包名、版本与下载统计；`npm` 字段不再为空。这对推送更新、near-real-time 更新检查更顺。
- **GitHub Release 通道**：目录也接受 `tarball:` 指向 GitHub Release 的预构建 `.tgz`。插件市场会展示并按这个包安装；目录的 `npm` / `version` 可以为空。本项目 0.4.x 走的就是这条（见上）。
- 两条通道可以并存；以后 npm 首发成功后，记得把条目补上 npm 信息或让目录自行识别，并让 `tarball` 与新版本保持一致。
