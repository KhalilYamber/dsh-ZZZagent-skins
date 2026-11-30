# 发布到 npm

自动发布走 GitHub Actions + **Trusted Publishing（OIDC）**，仓库里不存任何 npm token。

## 为什么第一次必须手动

npm 的 trusted publisher 只能挂在**已存在**的包上：包还没有，就没有那个设置页，OIDC 也就没有可信任的对象。所以首发必须手动一次，之后才全自动。

## 一次性设置（三步）

### 1. 手动首发

在本仓库根目录：

```sh
npm login
npm publish --access public
```

会要求输入一次性验证码（2FA）。这一步发出的就是当前 `package.json` 里的版本。

### 2. 登记 trusted publisher

打开 `https://www.npmjs.com/package/dsh-remielle-dan/access`，在 **Trusted Publisher** 里选 **GitHub Actions**，填：

| 字段 | 值 |
|---|---|
| Organization or user | `KhalilYamber` |
| Repository | `dsh-ZZZagent-skins` |
| Workflow filename | `release.yml` |
| Environment | 留空 |

### 3. 验证

升一个版本（见下），打 tag 推上去，看 Actions 里 `Release to npm` 是否成功。

## 之后每次发版

1. 改 `package.json` 的 `version` 与 `CHANGELOG.md`。
2. 提交。
3. 打 tag 并推：

```sh
git tag v0.3.4
git push origin main v0.3.4
```

`Release to npm` 会自动跑：校验 tag 与版本一致 → 列一遍包内容并检查没有私人文件 → `npm publish --provenance --access public`。

## 失败时

- **`tag 与 package.json 版本不一致`**：先改 `version` 再打 tag。
- **`包里出现了非发布文件`**：`package.json` 的 `files` 白名单被改坏了，回去收窄。
- **`403` / `EOTP`**：说明 trusted publisher 没登记好，或用的不是 OIDC 通道。回到第 2 步核对三个字段。
- **`You cannot publish over the previously published versions`**：这个版本号已经发过了，升版本号。

## 与插件市场的关系

`awesome-dsh-plugin` 的格式 1 索引（DSH 官方「发现」页读的那份）只收录**已发布到 npm** 的条目。发上 npm 之后，条目里原本 `npm: null` 的字段会被自动填上，下一次夜间构建即进索引，条目本身不用改。
