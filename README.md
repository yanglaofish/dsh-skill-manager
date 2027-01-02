# dsh-skill-manager

简体中文 · [English](README-en.md)

管理 DeepSeek Harness 技能库，设置工作区默认技能，也可以为单个会话独立选择技能。

## 4.5.1-alpha.1 · DSH 0.4.1-alpha.2

修复 Cordis 4.3.1-alpha.3 拒绝空对象导致面板和会话技能无法启动的问题。此预览版通过 npm alpha 标签发布。使用 DSH 0.4.0-rc.2 时可继续使用 4.5.0。

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@4.5.1-alpha.1
```

## 4.5.0 · 中英文界面

在 DSH「设置 → 通用设置 → 语言」切换中文或 English 后，技能库、包筛选、文件编辑器、工作区和会话立即更新。其他语言默认显示英文。技能正文、包名、路径、命令和用户填写的描述保持原样。

在同一连接内切换语言再返回设置面板时，插件会核对工作区和技能包，恢复选中的工作区、筛选条件、技能包草稿及 GitHub 勾选项。导入和更新不会自动重复提交。离开本地文件导入页面后，需要重新选取文件。

## 选择适合你的 DSH 版本

先用 `dsh --version` 或桌面版的「关于」查看内核版本。默认分支 `master` 与 `dsh4.x` 同步，提供 DSH 0.4 的最新代码。`dsh3.x` 和 `dsh2.x` 分别保留对应代际的实现。

| DSH 内核 | 已发布的 npm 安装源 | GitHub 安装源 |
| --- | --- | --- |
| 0.4.x 从 0.4.0-rc.1 起 | `@yanglaofish/dsh-skill-manager@4.5.0` | `github:yanglaofish/dsh-skill-manager#dsh4.x` |
| [0.3.x](https://github.com/yanglaofish/dsh-skill-manager/tree/dsh3.x) 从 0.3.0-rc.2 起 | `@yanglaofish/dsh-skill-manager@3` | `github:yanglaofish/dsh-skill-manager#dsh3.x` |
| [0.2.x](https://github.com/yanglaofish/dsh-skill-manager/tree/dsh2.x) 从 0.2.0-rc.2 起 | `@yanglaofish/dsh-skill-manager@2` | `github:yanglaofish/dsh-skill-manager#dsh2.x` |

### DSH 0.4 安装与升级

**[4.5.0 正式版](https://github.com/yanglaofish/dsh-skill-manager/releases/tag/v4.5.0)** 适用内核为 `>=0.4.0-rc.1 <0.5.0-0`。桌面版在插件管理中填写 `@yanglaofish/dsh-skill-manager@4.5.0`。Web 版运行下面的命令。

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@4.5.0
```

安装后重启对应的 DSH 实例，在「设置 → 技能管理」确认版本。Desktop 和 Web 分别安装，面板仅允许通过宿主认证的所有者访问。

使用 `@dsh4` 或 `@4` 跟随 4.x 正式版。省略后缀会跟随 npm 的 `latest`，旧版 DSH 请指定 `@3` 或 `@2`。从 GitHub 安装时，用表中对应代际的安装源替换包名。

## 技能包与会话控制

默认双栏，可切换四栏或「按包」。点击技能卡片即可查看和编辑。已有技能和新导入的独立技能都能加入多个包。

在 DSH `0.4.0-rc.2` 和 `0.4.1-alpha.1` 上，进入会话的「技能」页，勾选单个技能、切换整包或点「回到跟随」。保存成功后，回到对话输入 `/` 就会看到新的技能列表。这个[兼容方案](docs/ui-layout.md#会话内的斜杠候选)只刷新当前窗口里做过修改的会话。

在「技能库 → 技能包」新建「前端开发」和「后端开发」，两边都选上 `code-review`。在「工作区配置 → 按包」开启两个包，技能列表仍只有一项 `code-review`。停用任意一个包，另一个包仍能使用它。会话中的「技能」页也支持按包选择。

从「技能包 → 从 GitHub 导入」粘贴公开仓库或子目录链接，扫描后勾选所需技能。仓库链接和「检查更新」在包名旁显示。检查后只更新你勾选的成员。自建、目录和 ZIP 包显示「自建」，保留手工管理。详见[操作与限制](docs/skill-packages.md)和[来源管理需求 #4](https://github.com/yanglaofish/dsh-skill-manager/issues/4)。

### 按启用状态筛选

「全部技能 → 导入技能」仍然按独立技能入库。已有技能可从「技能包 → 新建技能包」勾选，也可通过「编辑成员」加入已有包。标签「包 · 前端开发 +1」表示同时属于两个包，调用时仍用 `/code-review`。

「筛选」菜单可以同时选择多个包，列表会合并所选包的成员，共享技能只显示一次。选择「未分包」可找出尚未归类的用户技能。在成员编辑器里也可按包筛选，再用「全选当前」批量添加。

点击搜索栏旁的「筛选」，勾选「仅看启用」或「仅看未启用」，再次点击或选择「全部」可取消筛选。按钮上的数字表示已选条件数。技能库和工作区配置按所选工作区判断，会话面板按当前会话的实际选择判断。可以继续输入关键词缩小范围。筛选不会改动启用状态，只读预设仅在「全部」中显示。

## 旧版 DSH 安装方式

**DSH 0.3.x（从 0.3.0-rc.2 起）使用插件 3.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@3
```

`@3` 可能因 [pnpm 的新版本等待期](https://pnpm.io/settings/dependency-resolution#minimumreleaseage)安装到较早的 3.x 版本。要直接安装 3.0.2，Web 版使用下面的命令，桌面版填写 `@yanglaofish/dsh-skill-manager@3.0.2`。

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@3.0.2
```

**DSH 0.2.x（从 0.2.0-rc.2 起）使用插件 2.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@2
```

Web 版安装后运行 `dsh web`。

[插件 3.0.2](https://github.com/yanglaofish/dsh-skill-manager/releases/tag/v3.0.2) 支持 DSH `>=0.3.0-rc.2 <0.4.0-0`。Windows 实测覆盖 Web 0.3.0-rc.2、rc.4、rc.5 和桌面内核 [0.3.0-rc.5](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.5)。在 DSH 0.2.2-rc.5 上实测，`@2` 安装的是 2.1.1。

DSH 0.1 用户可安装 `@yanglaofish/dsh-skill-manager@1`。旧编号 4.3.0 至 4.3.5 用于 DSH 0.1，已经弃用。

会话勾选保存后，下一次模型执行会使用新选择。在没有上述候选刷新兼容处理的版本上，`/` 菜单可能保留旧候选，可以直接输入完整的 `/技能名`，或保存草稿后刷新页面。

## 概述

一个 DeepSeek Harness（DSH）插件：统一查看、编辑、导入和管理技能，按照「技能库 / 工作区 / 会话」三层控制技能生效范围。技能放进库中不会自动启用；工作区选择提供会话默认值，会话也可以从库中独立勾选自己的技能集合。

## 3.0.2 · 分栏与文件编辑

- 技能库、工作区和会话保留选择的栏数。设置窗口较窄时，双栏和四栏使用紧凑卡片。极窄时可在卡片区横向滚动。
- 打开技能时优先显示根目录的 `SKILL.md`。查看和编辑时都能切换源码与预览。Markdown 的代码块、表格和脚注使用 DSH 原生组件，技能元数据可以单独展开。
- 窄屏点击文件夹图标切换文件。用 Ctrl+S 或 ⌘+S 保存，关闭、取消或切换文件时会提醒保留未保存的更改。快速切换时只读取最后选中的文件内容。

## 3.0.1 · 勾选与刷新

- 针对 [#1](https://github.com/yanglaofish/dsh-skill-manager/issues/1) 的勾选刷新现象，工作区和会话在保存后保留原列表，等待读取结果时暂时禁用重复操作。切换工作区或会话时仍会清空旧视图。
- 修复 Windows 并发读写时技能列表偶发返回 HTTP 500 的问题。创建锁文件遇到短暂的 `EPERM` 时最多重试三次，写入操作只执行一次。持续的权限错误仍会显示。

## 3.0.0 · DSH 0.3

- 修复 [#4](https://github.com/yanglaofish/dsh-skill-manager/issues/4) 报告的 DSH 0.3 面板无法使用问题。宿主校验来源和凭据，管理接口仅接受有效的所有者身份。
- 无需先选择工作区即可保存库文件。技能库始终编辑库文件，搜索命中的工作区技能按来源编辑。工作区副本消失时会停止保存，避免改写同名库文件。
- 工作区搜索结果隐藏库删除按钮，预设技能继续只读。现有技能库、工作区和会话配置沿用原路径。

## 2.1.1 更新

- 修复 [issue #3](https://github.com/yanglaofish/dsh-skill-manager/issues/3)：面板复用宿主
  `connection.requestRejection()`，支持已声明的可信域名与反向代理，同时保留宿主的
  Origin、端口和凭据校验。没有 connection 的组合仍只接受 loopback 同源请求。
- 会话技能依赖在启动时检查；缺包只提示一次，技能选择层降级后继续运行原生会话。
  创建、每步刷新和清理阶段的插件异常不再中断宿主，装配异常按会话去重告警。
- 原生目录下已有的 `<name>/SKILL.md` 不会自动迁入技能库；请通过“导入未托管技能”收纳。

验证与恢复方式见 [兼容性记录](docs/COMPATIBILITY-20261028.md)。

## 2.1.0 更新

本节描述 2.1.0；下面的里程碑记录描述各历史版本。

- **双入口管理**：DSH 0.2 原生侧栏增加“技能库”，默认双栏卡片；设置里的“技能管理”保留紧凑列表。
  两处复用同一个管理组件与操作逻辑，导入、删除、编辑、搜索和工作区配置保持一致。
  当前客户端内成功写入后自动刷新其他已打开面板；重新进入页面也会读取最新数据。
  侧栏依赖原生 `main` / `sidebar.panellist` 槽，宿主未提供时仍保留设置与会话入口。
  布局保留选定的栏数，颜色跟随 DSH 主题。会话里的“技能”勾选入口继续保留。
- **Markdown 草稿预览**：技能详情的 Markdown 编辑区可切换“源码 / 预览”，预览当前未保存内容；
  切换不保存、不改写 frontmatter，保存与取消仍由原按钮控制。复用 DSH 的 MarkdownText，
  兼容桌面版的 memo 组件导出；普通脚本和缺少渲染组件时继续使用源码编辑。
- **会话选择真实生效**：显式勾选从技能库或工作区选择，作用于当前 agent 的原生技能 provider。
  模型实际收到的目录、`skill` 工具和 `/技能名` 的直接调用遵守同一份选择；取消后禁止后续加载，
  不会撤回已经写入会话历史的技能正文。“回到跟随”恢复原生工作区行为，预设保持只读，
  技能自身的 `disable-model-invocation` / `user-invocable` 限制仍有效。
- **隔离与更新**：同工作区的会话互不影响；同一 DSH_HOME 的 profile 共享库和工作区，
  会话选择保存到 `skill-manager/sessions/profiles/<profile标识哈希>/`。
  旧全局会话 JSON 兼容读取，首次修改保存到当前 profile。界面保存后通知目录失效，
  每次模型执行前再刷新，覆盖另一个进程修改后的状态；重启、插件重载后仍读取保存的选择。
- **文件保护**：文件浏览与编辑拒绝目录之外的绝对路径和链接目标。
  导入在扫描范围外的同盘临时目录完整写入成功后才替换；非法附件、损坏 ZIP 或中途写入失败保留旧版本。
  同名不同内容的收纳来源保留并报告冲突，删除库技能不删除其他工具的独立来源。
- **并发**：共享数据变更用跨进程写锁串行化；JSON 经临时文件原子替换，损坏的工作区登记
  文件报错，不能被当成空表覆盖。不同端口的管理页面不能跨 profile 写入。

DSH 0.2 内置的 `/` 技能提示独立缓存技能目录，且在会话尚未启动 Agent 时按预设作用域读取；
会话勾选后，这份提示可能暂时与实际执行目录不一致。插件已验证下一次模型执行、`skill` 工具和
直接 `/技能名` 调用均按会话选择生效；提示列表的即时同步仍需 DSH 内核提供刷新事件及冷会话查询支持。

### 备份与恢复

覆盖、移除和旧格式迁移在原目录同级的隐藏 `.skm-backups/` 中保留原版本，接口返回
`backupPath`（库删除界面会显示）。恢复前停止相关 profile 的写入，将当前同名目录另行备份，
再把备份项移回原父目录并恢复原名称。备份不会自动清理；应确认新版本可用后再清理。
进程意外退出可能留下 `skill-manager/.write.lock`，其中记录 PID；确认该进程已经退出后
才能移除锁文件。锁不会按超时时间强制抢占仍活跃的写入。

Windows 无法创建符号链接时仍回退到工作区副本；副本不是自动同步目录。
工作区存在不同内容时再次启用会报告冲突，避免覆盖项目独立修改。

### 本地验证

使用 Node.js 24 执行 `npm test`。测试同时隔离 DSH_HOME、DSH_AGENTS_HOME。
安装官方 Windows 桌面版时，可验证真实模型目录、原生 skill 工具和作用域生命周期：

```powershell
node scripts/run-desktop-test.mjs 'E:\Agenttools\deepseek\app' scripts/session-runtime.test.cjs
node scripts/run-desktop-test.mjs 'E:\Agenttools\deepseek\app' scripts/audit-repro.cjs
```

两个脚本均在临时目录运行，不修改已安装的 profile。审查复现脚本的缺陷项修复后应为
`confirmed: false`，会话项另返回 `verified: true`。

## 界面预览

**设置页 · 四栏技能库**

![设置面板](assets/settings-panel.png)

**工作区启用白名单**

![工作区启用](assets/workspace-enable.png)

**技能文件浏览与预览**

![技能编辑](assets/skill-editor.png)

**会话级勾选**

![会话级控制](assets/session-picks.png)

DSH 的「技能」是带 YAML frontmatter 的 Markdown 文件，是代理可复用的能力包。技能一多就会散落，难以统一管理。dsh-skill-manager 把这一切收拢成一个管理平面：

- **技能库** — 列出/查看/编辑/导入/删除全部技能（目录形式：文件夹 + SKILL.md）。库只是可用技能池，不负责启用。
- **工作区技能** — 每个项目独立维护自己的默认技能集合；会话未固定自选时跟随工作区。
- **会话技能** — 针对当前会话临时勾选，默认跟随工作区，可固定自选（**库全集自由勾选**，不限于工作区启用集）。
- **跨层搜索** — 名称 / 描述 / 使用场景 / 正文全文匹配，带命中标注。
- **统一界面** — 侧栏宽屏版、设置紧凑版与会话技能面板共用管理逻辑，保留导入、编辑、搜索与预设只读能力。
- **跨插件集成** — 宿主侧提供 `skillManager` 服务门面，其他 Cordis 插件 `inject: ['skillManager']` 即可调用全部能力。

插件通过 DSH 原生技能 provider 将会话选择接入模型目录和技能加载工具，并管理技能在磁盘上的组织方式。

> **v2.0 里程碑（dsh 0.2 世代首发，取代 4.x 编号线）**：编号约定改为「插件大版本 = 它服务的 dsh 代际」——`2.x` 服务 dsh `0.2.x`，`1.x` 服务 dsh `0.1.x`（`1.3.5` = 旧 `4.3.5` 的同内容重编号），旧 `4.x` 已弃用。代码侧适配 dsh 0.2 的三处非兼容变更：① **预设层改走作用域 API** —— `agentPresets.resolvedRoots` 与磁盘预设目录在 0.2 均已消失，改为 `agentPresets.acquireScope(id)` + `ctx.skills.list({ scope })` 读取每个预设自己的技能层，并扣掉「环境目录 + 多预设共有」的部分，只保留该 preset 真正新增的贡献（租约在 finally 释放）；② **webServer 改为晚挂载懒注册** —— 0.2 里 `dsh-host-webserver` 在插件行 apply 之后才挂载，旧的 `apply` 期读一次 `ctx.webServer` 会静默不注册路由，现在走 `ctx.inject(['webServer'], cb)` 且注册成功会留一行 info 日志；③ **补齐世代声明** —— 新增 `@deepseek-ai/dsh-*` 的 `peerDependencies`（`>=0.2.0-rc.2 <0.3.0`），并新增清单级护栏 `test/manifest-compat.test.mjs`（17 项）拦住这些**静默失败**；④ 另修两处同源静默缺陷 —— 路由析构改用 `ctx.effect`（0.2 没有 `dispose` 事件，旧写法让 disposer 永不执行，重载时 `duplicate route` 会直接炸掉插件）、客户端"当前会话"改用官方口径推导（0.2 的会话快照没有 `current` 字段，旧读法让面板恒无当前工作区）；⑤ 修掉会话层一处写死缺陷 —— `/view` 回传的是「已保存的 cwd」而不是**生效的工作区**，未写过插件状态的会话因此拿到空 cwd，会话页的逐个勾选与「回到跟随工作区」全部以 `cwd 必须为工作区绝对路径` 失败（表现就是"点了完全没反应"）；现在服务端改用会话的**持久化 header**（`sessionPersistence.stat`，不取写所有权、与内存状态无关）解析工作区——`ctx.sessions` 是**按进程独立**的内存存储，而"只是打开一个会话"并不会把它放进去，所以旧写法在 test/desktop 任一实例里都会把这个会话解析成空工作区；同时客户端不再上传空 cwd，勾选里出现技能库之外的名字时会**明确列出**而不是静默丢弃。详见 [docs/VERSIONING.md](docs/VERSIONING.md) 与 [docs/RELEASE.md](docs/RELEASE.md)。
>
> **v4.3 里程碑**：浏览器信任围栏——面板 API（`/skill-manager/api/*`）接入与 dsh 官方 `/api` 一致的 confused-deputy 防线（`isTrustedPanelRequest`）：Host 必须为 loopback（localhost / 127/8 / [::1]，防 DNS rebinding）、`sec-fetch-site: cross-site` 一律 403（防 CSRF）、带 Origin 时须同源；测试 203 条。此围栏镜像 `dsh-client-connection` 的 `isTrustedApiRequest`（官方 RPC 通道内置，插件自建路由需自行复制），纯头判定、无额外依赖。
>
> **v4.2 里程碑**：引擎视角校验——`/view` 经原生 `ctx.skills.list({ cwd })` 查询引擎实际加载的技能集，工作区/会话面板对「工作区白名单已启用但引擎未加载（missing）」「同名被其他来源覆盖（shadowed）」的技能标红色角标（悬停显示原因）；配套 host 纯函数 `engineLoadState`/`collectEngineLoaded`；测试 190 条。原生 skills 接口仅作只读校验，磁盘白名单主链路保持不变。
>
> **v4.2.1 语义修正**（跟随审核修复）：① 引擎查询返回**空列表**一律按 `unknown` 处理（不亮角标）——宿主侧 `list()` 可能看不到挂在 scope 层的 provider，引擎实际仍加载着技能，空 ≠ 未加载，宁无声不误报；② `missing`/`shadowed` 只对**工作区白名单启用**（引擎契约该加载的磁盘事实）判定，纯会话勾选（视图层，v4.1 语义）不再被标「未加载」。
>
> **v4.1 里程碑**：会话层放开为库全集自由勾选（「回到跟随」一键恢复，隐式回跟随移除）；技能详情模态收束为单一文件浏览（Markdown 渲染预览、根目录节点、左右 15%/高度 30–80% 可拖）；工作区列表自动补齐会话存储（含未打开面板的工作区）、死路径读即清、面板显示插件版本角标。
>
> **v4.0 里程碑**：彻底移除单文件兼容（统一目录形式）、安全加固（路径穿越/zip 炸弹/越权 cwd 全防线）、平台兼容（Windows / Linux / macOS 均可部署）、前端体积预检、宿主服务门面、错误边界测试（165 条）。

## 使用

**推荐：页面管理** —— 启动 `dsh web` 后，进入设置 → 技能管理：

技能以包含 `SKILL.md` 的文件夹保存。在“全部技能”或搜索结果中点击技能卡片即可打开详情，也可以聚焦技能名后按 Enter 或空格。点详情中的“编辑”修改内容，再用顶部的“保存”或“取消”完成操作。单个文件的保存上限为 2 MB。可通过“导入技能”批量导入技能文件夹。
- 在**工作区配置**顶部的下拉菜单中选择工作区，默认定位到当前会话的工作区。下方列出启用情况，预设技能只读并标注所属预设。
- **搜索框**：输入关键词即跨全部层级全文检索（名称/描述/whenToUse/正文），结果标注命中字段与上下文片段。
- **会话页「技能」tab**：查看并临时调整当前会话启用的技能子集。

**备选：对话管理** —— 直接对 agent 说：

- 「列出我有哪些技能」
- 「把 markdown-formatter 在工作区启用」
- 「导入这个技能压缩包」
- 「搜索包含 SQL 优化的技能」

agent 会调用 `skill_manager_*` 工具（共 13 个）完成操作。其他插件则可通过 `inject: ['skillManager']` 直接调用宿主服务门面（list/get/edit/delete/importZip/workspaceToggle/sessionSet 等 17 个方法）。

## 卸载

```sh
dsh plugin --profile web remove @yanglaofish/dsh-skill-manager
```

## 技术方案

### 整体架构

插件由「宿主侧」（Node，随 DSH 主进程运行）与「客户端侧」（浏览器 bundle，随 Web UI 运行）两部分组成，通过 `/skill-manager/api/*` 自注册 HTTP 接口衔接。宿主侧为原生 ESM（无编译步骤），客户端侧为手写 `react.createElement` 的原生 JS bundle。

```
dsh-skill-manager
├── lib/
│   ├── index.js               宿主侧（原生 ESM，无需编译）
│   │   ├── 模块级函数         扫描/解析/CRUD/导入/搜索/工作区/会话/预设/
│   │   │                      安全门禁（isValidIdentifier/isAbsolutePath/
│   │   │                      samePath/assertRegisteredWorkspace）
│   │   └── apply()            装配 13 个 skill_manager_* 工具 + HTTP 路由
│   │                          （webServer 晚挂载，走 ctx.inject 懒注册）
│   │                          + skillManager 宿主服务门面 + sessions/
│   │                          agentPresets 注入解析 + 预设层作用域读取
│   └── client.js              客户端 bundle（__ModuleLoader__ 包装）
│       ├── SkillManagerPanel    设置页：统计条 + 双 tab + 搜索 + 分页 + 详情模态
│       ├── WorkspaceSkillsPanel 工作区/会话技能面板
│       ├── SkillDetailModal      详情模态：文件浏览（默认 SKILL.md）+ 编辑
│       └── SkillRow             三处共用的统一技能行组件
├── cordis.patch.yml          bundle patch：挂载宿主侧插件行
├── test/
│   ├── unit.mjs              隔离单测（临时 DSH_HOME，含错误边界）
│   ├── manifest-compat.test.mjs  世代护栏：peer 范围 / 客户端 inject / 晚挂载 webServer / 预设作用域
│   └── seed-sample.mjs       示例技能写入工具（开发验证用）
├── docs/
│   ├── VERSIONING.md         版本约定：插件大版本 = 它服务的 dsh 代际
│   └── RELEASE.md            发布手册：test profile → tag → CI → 淘宝强制同步 → web → desktop
├── README.md / README-en.md
└── package.json              bundle 清单：exports + dsh.client + dsh peer 世代声明
```

**核心设计原则**：技能的状态只有单一事实源 —— 磁盘上的目录结构。技能存放在技能库（`~/.dsh/skill-manager/library/`，引擎不扫描），工作区启用是 `<项目根>/.dsh/skills` 里的白名单（引擎唯一可见源），会话勾选在独立 JSON；所有界面与工具都读取同一份磁盘事实，不存在内存态与磁盘态的分叉。项目根与 dsh 引擎一致 —— 从会话 cwd 向上找最近的 `.git` 所在目录（`dsh-skill-filesystem.findProjectRoot`），找不到就回落为 cwd：子目录工作区的启用会正确落在仓库根，旧版建在 `<cwd>/.dsh/skills` 的链接会自动合并迁移过去。

### 三层模型

```
┌─ 会话层  (Session)     ~/.dsh/skill-manager/sessions/<sessionId>.json
│    默认跟随工作区；可用库中任意技能固定自选
├─ 工作区层 (Workspace)  <项目根>/.dsh/skills/  ← 引擎唯一扫描的工作区根
│    symlink/copy → 技能库文件；存在 == 该工作区启用
└─ 技能库   (Library)    ~/.dsh/skill-manager/library/  ← 纯技能池，引擎不扫
                         所有用户技能平铺于此；不做启用/停用
```

**关键语义**：技能库不是「全局启用」——库中的技能对任何工作区都不可见，直到某个工作区把它勾选进 `<项目根>/.dsh/skills`（白名单）。这避免了旧模型「全局启用了但项目不想开」的冲突：启用与否完全由每个项目自己决定。技能库位于 `~/.dsh/skill-manager/` 下，不在任何被扫描的磁盘根里（dsh 0.2 的 `dsh-skill-filesystem` 只扫项目根 `.dsh/skills` / `.agents/skills`、`customSkillDirs` 与用户根），天然实现白名单。第三层「预设」由 dsh 引擎自己贡献，见下。

**预设层在 dsh 0.2 的口径**：预设不再是磁盘目录，而是 `@deepseek-ai/dsh-agent-preset` 加载器行——它把自己的 `plugins`（其中可能挂载 `dsh-skill-filesystem` + `customSkillDirs`）挂进该预设**自己的作用域**。因此本插件这样做：

1. `agentPresets.list()` 拿到预设清单（live 的 `name`/`order` 优先，`standard` / `ptc` / `minimal` / `cordis` 的 id 表只作兜底）；
2. 对每个预设 `acquireScope(id)` 取一个 **引用租约**（`dsh-agent-preset-registry` 的 `retain` 只做计数，不是重新挂载；未知/损坏的预设会抛，直接跳过），用它的 `key` 作 `ctx.skills.list({ scope })` 的 `scope`，**用完必须在 finally 里 `Symbol.asyncDispose`** 释放，否则该代际永不回收；
3. 扣掉「宿主层（bundled/runtime 内建注册）」与「出现在 ≥2 个预设里的技能」——项目/用户磁盘技能在每个预设作用域里都能看到，不扣掉就会把同一批用户技能按预设数重复列一遍；
4. 剩下的才是该 preset 真正新增的贡献（例如创造模式经 `customSkillDirs` 挂载的 `cordis-plugin-development` 等捆绑技能），只读展示。

### 关键模块

| 模块 | 职责 |
| --- | --- |
| `parseSkillDoc / serializeSkillDoc` | 技能文档解析/序列化：YAML frontmatter + 正文，剥离 UTF-8 BOM |
| `scanDir / findSkill / searchSkills` | 目录扫描、按名定位、跨层全文搜索（命中字段 + 片段） |
| `importSkillDocs / importSkillZipFromBuffer` | 文件夹批量导入 / zip 包导入，逐项校验、部分失败不中断 |
| `linkGlobalSkillToWorkspace / unlink…` | 工作区启用/停用：目录级 symlink 优先，失败降级整目录复制（fs.cp） |
| `readSessionConfig / setSessionSkills` | 会话勾选读写：显式子集（库全集自由勾选）与跟随工作区 |
| `scanPresetSkills` | 预设层读取：`apply()` 装入 0.2 版本的作用域 provider（`agentPresets.acquireScope` + `ctx.skills.list({scope})` + 扣减宿主/共有技能），未运行 `apply()` 或旧内核时回退到 0.1 的磁盘预设目录扫描 |
| `normalizeParameters / registerTool` | 工具参数规范化为标准 JSON Schema（等价 defineTool） |
| `isValidIdentifier / isAbsolutePath / samePath / assertRegisteredWorkspace` | 安全门禁：标识符白名单、平台无关绝对路径、大小写不敏感路径比较、写操作仅限已登记工作区 |
| `SkillManagerPanel / WorkspaceSkillsPanel / SkillDetailModal / SkillRow` | 设置页与会话页 UI、统一行组件、详情模态、分页与排序 |

### 数据流

**查看列表（/list）**

`scanDir(skillsRoot()) + scanPresetSkills() + listWorkspaces()` 并行收集，合并为「技能库 → preset」的技能数组，连同统计条（技能库总数/preset 数/登记工作区数）一次返回。

**工作区解析（/view）**

Client 从会话 store 取当前 sessionId → `/view?sessionId=` → 宿主经 `ctx.sessions.get(id).header.cwd` 解析工作区（免手填路径），并自动登记该工作区；同一响应带回工作区列表供下拉选择，消除「暂无工作区」竞态。

**工作区启用（/workspace/toggle）**

目录形式技能整目录启用：优先 `symlink(sourceDir, targetDir, 'dir')` 创建目录符号链接（单副本、编辑即时同步；Windows 未开启开发者模式时自动降级）；降级用 `fs.cp` 整目录复制（跨盘可用）。重启用先清理旧目录再重建，幂等。写操作（toggle/文件写入/会话设置）仅允许**已登记工作区**，杜绝越权修改任意磁盘路径。

**会话设置（/session/set）**

Client 勾选技能即固定显式子集（`explicit=true`）：宿主允许库中任意技能入选（工作区启用集只定义「跟随」默认值，不限制显式自选）；点「回到跟随」恢复 `explicit=false`、清空子集，会话回到工作区启用集。

**搜索（/search?q=）**

跨全局（启用+禁用）/ preset / 所有已登记工作区收集，大小写不敏感子串匹配名称/描述/whenToUse/正文；同名去重按「工作区 > 全局 > preset」优先级，返回命中字段 `why` 与正文片段 `snippet`。

### 关键设计细节

- **Windows 跨盘**：`~/.dsh` 在 C 盘、工作区在 D 盘时硬链接必然失败（`EXDEV`）。symlink 需要开发者模式/管理员权限，故设计为**优先目录 symlink、自动降级整目录复制**，两种传输方式对外行为一致。
- **跨平台部署**（v4.0）：绝对路径判断用 `node:path.isAbsolute`（Windows 正/反斜杠、POSIX `/`、UNC 均正确）；路径相等比较 `samePath` 在 Windows 大小写不敏感；客户端路径分隔符归一化。Windows / Linux / macOS 均可运行。
- 插件会校验技能名和会话标识，只允许向已登记的工作区写入。上传和保存前会检查大小。普通请求体上限 2 MB，ZIP 上限 50 MB、1,000 个条目，解压后上限 100 MB。
- 面板错误提示跟随 DSH 语言，外部诊断和原有工具返回的错误保留原文。
- **UTF-8 BOM**：Windows 编辑器常给文件加 BOM，破坏严格的 `^---` frontmatter 分隔符导致整段解析失败——`parseSkillDoc` 开头剥离。
- **工具 schema**：裸 `parameters` 映射（`{key: spec}`）在模型投影时被当作 JSON Schema 读取，`type` 为 null 直接报错。`registerTool` 统一规范化为 `{type:'object', properties, required}`（与 `defineTool` 输出等价），13 个工具全部通过校验。
- **宿主服务门面**（v4.0）：`ctx.provide('skillManager', …)` 暴露 17 个方法的编程接口，其他插件 `inject: ['skillManager']` 即用，无需走 HTTP 或模型工具。
- **复用 dsh 渲染器**：Markdown 预览 `require` 种子模块 `@deepseek-ai/dsh-client-ui-primitives` 取用官方 `MarkdownText`（KaTeX 数学 + 代码高亮 + 表格），不内置任何 markdown 库。
- **预设层读取（v2.0 改写）**：dsh 0.1 把 preset 放在磁盘目录里（`agent-presets` 服务的 `resolvedRoots`），bundle 以 junction 安装时基于 `import.meta.dirname` 的相对发现会失效，所以旧版从服务拿权威根。dsh 0.2 两者都没了（`resolvedRoots` 全库 0 命中、不再有 preset 目录，且注册表明确"不扫描目录、不接受 preset 路径"），改为**作用域读取**：`agentPresets.acquireScope(id)` → `ctx.skills.list({ scope })`，用完在 finally 里 `Symbol.asyncDispose` 释放租约。
- **webServer 晚挂载（v2.0）**：`dsh-host-webserver` 在插件行 apply **之后**才挂载，`apply` 期读一次 `ctx.webServer` 会静默不注册路由。改为 `ctx.inject(['webServer'], cb)`（服务已存在则立即执行，后到则稍后执行），并用 `panelApiRegistered` 保证只注册一次。
- **析构必须走 `ctx.effect`（v2.0）**：dsh 0.2 **没有** `dispose` 事件（全库 0 命中，cordis 的卸载通知是内部事件 `internal/plugin`），旧的 `ctx.on('dispose', …)` 永不执行。这不只是泄漏——`webServer.register` 对同一 `(kind, path)` 重复注册会**抛错**，所以插件第一次重载/重启用就会在 `apply` 里炸掉整个插件。现在路由 disposer 注册为 `ctx.effect(() => unregisterRoute, label)`。
- **当前会话推导（v2.0）**：客户端 `sessions.list` 快照在 0.2 是 `{ids, byId, phase, projectionsBySession}`，**没有 `current`**；旧读法让"当前会话"恒为空，面板的工作区下拉总是定位不到。改为官方口径：`byId` 里被主视图 retain 的那一行（`retainedBy.mainView > 0`）。
- **引擎可见性查询要带 scope（v2.0）**：dsh 0.2 把技能目录按 scope 分层，而基础 host `skill-filesystem` 行在本组合里是 `disabled`（本地发现归 preset 所有），因此无 scope 的 `ctx.skills.list({cwd})` **只看得到 runtime/bundled**，"工作区白名单是否真被引擎加载"的角标永远点不亮。改为先解析活体 Agent 的 preset 作用域服务（`agents.get(sessionId)` → `agentPresets.serviceFor(agent, 'skills')`），拿不到再退回全局注册表。
- **无构建步骤**：宿主侧与客户端侧都是纯 JS，客户端 bundle 手写 `react.createElement`，不依赖 JSX/TS/打包器，安装即用。

## 开发

```sh
npm test                       # 执行下方两组测试
node test/unit.mjs             # 隔离单测，使用临时 DSH_HOME
node --test test/*.test.mjs    # 集成、兼容性与双语测试
```

`test/manifest-compat.test.mjs` 拦的是**单测抓不到**的那一类问题——它们全都是"静默失败"：
peer 范围不满足时 dsh 会整包跳过插件、`webServer` 写进顶层 inject 会让插件在无 web 服务的
composition 里永久 pending、`ctx.on('dispose')` 在 0.2 里根本不存在（导致重载时 `duplicate route`
抛错）、`resolvedRoots` 已消失、客户端快照没有 `current` 字段。改 peer / inject / 客户端半边 /
预设层之后，**先跑绿再重启**。

- 所有文件操作均为模块级函数，无需真实运行环境即可单测；`apply()` 只在装配阶段工作。
  `manifest-compat` 用假 ctx 真跑一次 `apply()`：注册路由、重放注入、跑掉 `ctx.effect` 的
  disposer、并调用 `/skill-manager/api/view` 验证会话作用域解析。
- **本地开发模式**（改代码重启即生效）：`test` profile 已用 `link:` 指向本目录，改完重启即可。
- **发布**：`git tag vX.Y.Z && git push origin vX.Y.Z` → GitHub Actions 自动跑测试、发布 npm、
  并主动强制同步淘宝源。完整步骤（含 web / desktop 两个 profile 的更新方式）见
  [docs/RELEASE.md](docs/RELEASE.md)；版本号怎么定见 [docs/VERSIONING.md](docs/VERSIONING.md)。
- **人工发布兜底**：`npm version patch`（或手改）→ `npm publish` → 再补 tag（CI 的发布步骤是幂等的，
  版本已存在会跳过而不是失败）。

## 许可

MIT
