# 版本约定（dsh-skill-manager）

## 1. 分支与版本

`master` 始终跟随最新 DSH 代际的开发分支。当前代际为 0.4。功能合入 `dsh4.x` 后，将同一份代码合入 `master`，再用 `git diff --exit-code origin/dsh4.x origin/master` 核对内容。旧版修复在对应代际分支维护。合并分支与发布 npm 分开进行。

| 插件版本 | DSH 内核 | 维护分支 |
| --- | --- | --- |
| 4.4.0 起（含 4.4.0 的候选版） | `>=0.4.0-rc.1 <0.5.0-0` | `dsh4.x` 和 `master` |
| 3.x | `>=0.3.0-rc.2 <0.4.0-0` | `dsh3.x` |
| 2.x | 0.2.0-rc.2 起的 0.2.x | `dsh2.x` |
| 1.x | 0.1.x | `legacy-1.3.5` |

历史版本 4.0.0 至 4.3.5 用于 DSH 0.1。旧版 4.3.5 的代码曾重新编号为 1.3.5。DSH 0.1 请安装 `@1`，DSH 0.4 请安装 `@4.4.0` 或通过 `@dsh4` 跟随 4.x 正式版。

### npm 渠道

`publish.yml` 校验标签为 `v<package.json 中的 version>`。4.x 的 alpha 使用 `alpha`，beta 和 rc 使用 `next`，正式版使用 `latest` 和 `dsh4`。POC 和普通分支推送不会发布。`dsh2` 和 `dsh3` 渠道保留各自的最新正式版。安装命令见 [README](../README.md)。

## 2. 哪一位该 +1

| 变更 | 位数 | 例 |
|---|---|---|
| 支持的 dsh 代际变了，或插件对外契约破坏性变更（工具新增/删除参数、HTTP API 改语义、宿主服务门面改签名） | 大版本 | `1.3.5 → 2.0.1` |
| 新增能力、向后兼容 | 次版本 | `2.0.1 → 2.1.0` |
| 修 bug、改文案、仅内部重构 | 修订 | `2.1.0 → 2.1.1` |

DSH 0.3 改用宿主传入的身份，插件从 `3.0.0` 起支持该契约。0.2 用户继续使用 2.x。

---

## 3. peerDependencies 就是世代声明（务必理解，它决定插件会不会被整包跳过）

`@deepseek-ai/dsh-app-boot` 的 `evaluatePluginCompatibility` 会拿 `package.json` 里每一条
`@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` 的 peer 范围，跟**运行时版本**做
`semver.satisfies(..., { includePrerelease: true })`。**只要有一条不满足，整个 bundle 在启动时被跳过**
——没有构建错误、没有报错栈，只有一行 warning，插件就是不见了。

因此本仓库的规矩：

1. 4.x 主线的 peer 范围为 `>=0.4.0-rc.1 <0.5.0-0`。宿主会纳入预发布版本，使用 `-0` 上界才能排除 0.5 的 alpha 和 rc。
2. 范围写错是"静默消失"级别的事故，所以有一道清单级护栏：
   `test/manifest-compat.test.mjs` 会断言每条 dsh peer 范围覆盖 `SUPPORTED_RUNTIMES`，
   并顺手记录那个真实陷阱（`^0.1.5-rc.2` 永远匹配不到 `0.2.0-rc.2`）。
3. **改 peer 范围 = 改版本号线**：范围一变，就说明支持的内核世代变了，大版本要跟着走。
4. `@deepseek-ai/cordis`、`@deepseek-ai/schemastery` 这类**不以 `dsh` 开头**的包不在检查范围内，
   但仍然是真实依赖，该声明就声明。

> 提醒：profile **从不安装** `@deepseek-ai/*`。它们由部署（app.asar / 全局 CLI）提供，
> profile 的模块解析会兜底到部署副本。peer 只是让 dsh 帮你做代际判定。

### 4.x 当前声明了哪些 peer

只声明本插件真正有契约关系的包，全部使用**同一个**验证过的范围串：

| 包 | 理由 |
|---|---|
| `@deepseek-ai/dsh-tools` | 工具注册表（`ctx.tools.register` 的 schema 契约） |
| `@deepseek-ai/dsh-session` | `ctx.sessions`（会话存储与 header.cwd） |
| `@deepseek-ai/dsh-skill` | `ctx.skills`（分层技能注册表：`list/snapshot/get`、`SkillViewOptions.scope`） |
| `@deepseek-ai/dsh-scope` | 会话和预设作用域 |
| `@deepseek-ai/dsh-skill-filesystem` | 从技能库读取技能及附属资源 |
| `@deepseek-ai/dsh-agent-preset-registry` | `ctx.agentPresets`（`list` / `acquireScope` / `serviceFor`） |
| `@deepseek-ai/dsh-host-webserver` | 面板 HTTP 路由（`webServer.register` 的 `(kind, path)` 唯一性契约） |
| `@deepseek-ai/cordis` | 不在 dsh 命名空间内，因此**不参与**世代判定；只声明真实依赖的 ctx API 世代 |

所有 `@deepseek-ai/dsh-*` 范围均为 `>=0.4.0-rc.1 <0.5.0-0`。

**注意两件事**：

1. 0.1、0.2 和 0.3 内核使用各自的插件版本线。不要豁免 4.x 的版本检查。
2. `webServer` / `agentPresets` 是**可选使用**的服务（代码里用 `ctx.get()` 在调用时取，拿不到就降级），
   但它们仍然出现在 peer 里——peer 是**世代声明**，不是"必需服务"声明；"必需服务"由 `inject` 表达，
   而 `inject` 里只有 `tools` 与 `sessions`。

---

## 4. 历史版本管理

弃用旧 4.x 版本时，先核对精确版本号。`^4.0.0` 会覆盖后续的 4.4.x 正式版，不能用来标记整个历史系列。各代际的安装说明使用各自的明确版本或分支。

## 5. 版本号出现在哪些地方（改版本时一起对齐）

| 位置 | 说明 |
|---|---|
| `package.json` → `version` | 唯一真源，CI 用它发布 |
| git tag `v<version>` | 必须与 `package.json` 完全一致，打错的 tag 会发布错版本 |
| `README.md` 的里程碑段落 | 面向用户的能力说明 |
| `lib/index.js` 的 `PKG_VERSION` | 无需手改：运行时从 `package.json` 读，设置面板角标即它 |

---

## 6. 相关文档

- [`docs/RELEASE.md`](RELEASE.md) —— 一次发布的完整步骤（开发 → test profile 实测 → tag → CI →
  淘宝强制同步 → 更新 web → 装到 desktop）。
- `test/manifest-compat.test.mjs` —— 世代护栏，改 peer / 客户端 inject / host inject 后必须先跑绿。
