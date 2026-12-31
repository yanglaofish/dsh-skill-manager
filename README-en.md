# dsh-skill-manager

[简体中文](README.md) · English

Manage your skill library, choose workspace defaults, and override them for individual DeepSeek Harness sessions.

### Bilingual preview in 4.5.0

Switch languages under **Settings → General → Language** in DSH. The library, filters, editor, workspace and session controls update immediately. Choose Chinese or English. Other languages use English as the fallback. Your descriptions, package names, files, paths and slash commands stay as written.

When you return from General after a language change, the settings panel restores your selected workspace, filters, package draft and GitHub selections within the same connection. It checks that the workspace or package is still available. It never resubmits an import or update. Select any local files again if you leave an import in progress.

To try the branch build with DSH 0.4, run `npm pack` in this checkout and install it with `dsh plugin --profile web add ./yanglaofish-dsh-skill-manager-4.5.0.tgz`. The table below lists published versions. The 4.4.0 panel uses Chinese labels.

## Choose your DSH version

Check `dsh --version` or **About** on Desktop. The default branch `master` tracks `dsh4.x` for DSH 0.4. The `dsh3.x` and `dsh2.x` branches retain support for earlier generations.

| DSH runtime | Published npm package | GitHub source |
| --- | --- | --- |
| 0.4.x from 0.4.0-rc.1 | `@yanglaofish/dsh-skill-manager@4.4.0` | `github:yanglaofish/dsh-skill-manager#dsh4.x` |
| [0.3.x](https://github.com/yanglaofish/dsh-skill-manager/blob/dsh3.x/README-en.md) from 0.3.0-rc.2 | `@yanglaofish/dsh-skill-manager@3` | `github:yanglaofish/dsh-skill-manager#dsh3.x` |
| [0.2.x](https://github.com/yanglaofish/dsh-skill-manager/blob/dsh2.x/README-en.md) from 0.2.0-rc.2 | `@yanglaofish/dsh-skill-manager@2` | `github:yanglaofish/dsh-skill-manager#dsh2.x` |

### Install or upgrade on DSH 0.4

**[4.4.0 stable](https://github.com/yanglaofish/dsh-skill-manager/releases/tag/v4.4.0) includes skill packages.** It supports DSH `>=0.4.0-rc.1 <0.5.0-0`. On Desktop, enter `@yanglaofish/dsh-skill-manager@4.4.0` in the plugin manager. On Web, run the following command.

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@4.4.0
```

Restart the corresponding DSH instance and check the version under **Settings → Skill Manager** (技能管理 in 4.4.0). Desktop and Web use separate plugin installations. Panel access requires an authenticated owner.

Use `@dsh4` or `@4` to track stable 4.x releases. Omitting the suffix follows npm’s `latest`, currently 4.4.0. Use `@next` to try release candidates. For GitHub installs, replace the package name with the matching source from the table.

## Skill packages and session controls

The default layout uses two columns. Choose **4 columns** for a denser view or **By package** to browse packages. Click a card to view or edit a skill.

On DSH `0.4.0-rc.2` and `0.4.1-alpha.1`, type `/` after saving a skill selection, switching a package or returning to workspace defaults in a session. The menu reads the updated catalog for that session in the current window. Other DSH versions retain their native cache behavior.

Open **Skill Library → Skill Packages → Import from GitHub** to scan a public repository or subdirectory. Select skills to import, then use **Check for updates** next to the repository to review and apply selected changes. Locally assembled packages and folder or ZIP imports show **Custom** and stay offline. Package switches preserve manually selected and shared skills. See the [skill package guide in Chinese](docs/skill-packages.md).

### Filter by activation

The original import under **All Skills** keeps skills independent. Create or edit a package to add existing skills. The package filter accepts multiple groups and **Ungrouped** for unassigned skills. Shared results appear once. The member editor supports the same filter and bulk selection. Package labels leave the original slash command, such as `/code-review`, unchanged.

Open **Filter** beside the search field. The scrollable menu groups activation status and package membership. Its badge counts active conditions. The library and workspace panels use the selected workspace. The session panel uses the effective session selection. Filters combine with text search and never change activation. Read-only presets appear only under **All**.

## Install on older DSH versions

**DSH 0.3.x from 0.3.0-rc.2 · plugin 3.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@3
```

The `@3` range can select an earlier 3.x release when [pnpm delays newly published versions](https://pnpm.io/settings/dependency-resolution#minimumreleaseage). To install 3.0.2 specifically, run the command below or enter `@yanglaofish/dsh-skill-manager@3.0.2` on Desktop.

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@3.0.2
```

**DSH 0.2.x from 0.2.0-rc.2 · plugin 2.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-skill-manager@2
```

Run `dsh web` after installation.

[Plugin 3.0.2](https://github.com/yanglaofish/dsh-skill-manager/releases/tag/v3.0.2) supports DSH `>=0.3.0-rc.2 <0.4.0-0`. Verified on Windows with DSH Web 0.3.0-rc.2, rc.4 and rc.5, and the Desktop runtime [0.3.0-rc.5](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.5). On DSH 0.2.2-rc.5, `@2` installed 2.1.1.

DSH 0.1 users can install `@yanglaofish/dsh-skill-manager@1`. The old 4.3.x packages were built for DSH 0.1 and are deprecated.

The next model step uses your saved selection. On versions without the menu refresh described above, type the full `/skill-name` or refresh the page after saving drafts to work around stale entries.

## Overview

Version 3.0.2 keeps the selected two or four columns in narrower settings panels. The file browser supports Markdown code blocks and footnotes, collapsible skill metadata, source and preview modes, and keyboard shortcuts for saving. It checks for unsaved changes before closing or switching files.

Version 3.0.1 keeps the skill list in place while a workspace or session selection refreshes ([#1](https://github.com/yanglaofish/dsh-skill-manager/issues/1)). It also retries temporary Windows lock creation failures without replaying a write.

Version 3.0.0 supports DSH 0.3 starting at 0.3.0-rc.2. The panel uses the owner's authenticated DSH session. Library edits can be saved without selecting a workspace. Workspace search results open their own copies and cannot remove the library entry. Keep version 2.x for DSH 0.2.

A DeepSeek Harness (DSH) plugin for listing, editing, importing, and managing skills across **library / workspace / session** layers. The library stores skills without enabling them; workspace selections provide session defaults, and each session may explicitly choose skills from the library.

Version 2.1.0 adds a sidebar library view, Markdown draft preview, and a native skill provider that makes session selections affect the model catalog, the `skill` tool, and direct `/skill-name` invocation. DSH 0.2 caches its built-in `/` suggestions separately; after a selection changes, those suggestions may temporarily differ from the effective runtime catalog, especially before a session starts an Agent.

DSH "skills" are Markdown files with YAML frontmatter — the reusable capability packages of agents. Once you accumulate many of them, they scatter across the global directory, per-project directories, and even presets, becoming hard to manage. dsh-skill-manager gathers all of that into a single management plane:

- **Global skills** — list / view / edit / import / delete every skill (directory form: folder + SKILL.md). The library is a pure skill pool; it does not decide enablement.
- **Workspace skills** — each project maintains its own default skill set; sessions follow it unless explicitly pinned.
- **Session skills** — temporarily toggle skills for the current session; defaults to *follow workspace*, can pin an explicit subset chosen freely from the whole library (not limited to the workspace set).
- **Cross-layer search** — full-text matching over name / description / whenToUse / body, with hit-field annotations.
- **Unified UI** — a wide sidebar library, compact settings view, and conversation skill panel share management behavior, including import, editing, search, and read-only presets.
- **Cross-plugin integration** — a host-side `skillManager` service façade; other Cordis plugins can `inject: ['skillManager']` and call every capability.

It registers a native DSH skill provider for session selections and manages how skills are organized on disk.

> **v2.0 milestone (first release of the dsh 0.2 generation; supersedes the 4.x numbering)**: the versioning convention is now "the plugin's major version is the dsh generation it serves" — `2.x` serves dsh `0.2.x`, `1.x` serves dsh `0.1.x` (`1.3.5` is the old `4.3.5` renumbered, same content), and the old `4.x` line is deprecated. The code adapts to three breaking changes in dsh 0.2: ① **the preset layer now reads through the scope API** — `agentPresets.resolvedRoots` and on-disk preset directories are both gone in 0.2, so presets are read with `agentPresets.acquireScope(id)` + `ctx.skills.list({ scope })`, subtracting the ambient catalog and anything every preset shares (the lease is released in a `finally`); ② **webServer is mounted late, so the route registers lazily** — 0.2 mounts `dsh-host-webserver` after plugin rows apply, and the old single `ctx.webServer` read during `apply` silently registered nothing; it now goes through `ctx.inject(['webServer'], cb)` and logs one info line on success; ③ **generation declaration added** — `@deepseek-ai/dsh-*` `peerDependencies` (`>=0.2.0-rc.2 <0.3.0`) plus a manifest-level guard, `test/manifest-compat.test.mjs` (17 assertions), that catches these **silent** failures. Two same-family defects were fixed too: teardown now goes through `ctx.effect` (0.2 has no `dispose` event, so the old disposer never ran and the first reload would throw a `duplicate route` inside `apply`), and the client's "current session" read now uses the official derivation (the 0.2 session snapshot has no `current` field). ⑤ A hard-coded defect in the session layer was fixed too — `/view` returned the *saved* cwd instead of the **effective workspace**, so a session that had never written plugin state received an empty cwd and every per-skill toggle plus "back to follow workspace" failed with `cwd must be an absolute workspace path` (which the user sees as "clicking does nothing"); the host now resolves the workspace from the session's **durable header** (`sessionPersistence.stat`, no write ownership, independent of in-memory state) — `ctx.sessions` is a **per-process** in-memory store and merely opening a session does not put it there, so the old read resolved that session to an empty workspace in either the test or the desktop instance; the client no longer posts an empty cwd, and names outside the skill library are now listed explicitly instead of being dropped silently. See [docs/VERSIONING.md](docs/VERSIONING.md) and [docs/RELEASE.md](docs/RELEASE.md).
>
> **v4.1 milestone**: session layer unlocked to the full library set (one-click "back to follow", implicit auto-follow removed); detail modal consolidated into a single file browser (rendered Markdown preview, root directory node, draggable split — left ≥15%, height 30–80vh); workspace picker auto-fills from the session store (including panels never opened) and dead paths are pruned on read; the panel shows the plugin version badge.
>
> **v4.0 milestone**: single-file compatibility fully removed (directory form only), security hardening (path-traversal / zip-bomb / cwd-escape defenses), cross-platform (Windows / Linux / macOS), front-end size pre-checks, host service façade, error-boundary tests (165 assertions).

## Usage

After starting `dsh web`, open **Settings → Skill Manager**.

- Click a skill card in the library or search results to open its root `SKILL.md`. You can also focus the skill name and press Enter or Space. Select **Edit** to change the source. Use **Save**, Ctrl+S or ⌘+S to write the file (up to 2 MB). On narrow screens the folder button opens the file list.
- Under **Workspace settings**, choose a workspace in the dropdown. It defaults to the current session's workspace. The list shows which skills it uses. Preset skills are read-only and show their preset's name.
- **Search box**: type a keyword for cross-layer full-text search (name / description / whenToUse / body); results annotate hit fields and show context snippets.
- **Conversation "Skills" tab**: view and temporarily adjust the current session's enabled skills.

**Alternative: manage via chat** — just tell the agent:

- "List my skills"
- "Enable markdown-formatter in this workspace"
- "Import this skill zip"
- "Search for skills mentioning SQL optimization"

The agent drives the operation through the 13 registered `skill_manager_*` tools. Other plugins can call the host `skillManager` service façade directly via `inject: ['skillManager']` (17 methods: list/get/edit/delete/importZip/workspaceToggle/sessionSet etc.).

## Uninstall

```sh
dsh plugin --profile web remove @yanglaofish/dsh-skill-manager
```

## Technical overview

### Architecture

The plugin has a **host half** (Node, runs inside the DSH main process) and a **client half** (browser bundle, runs inside the Web UI), connected through a self-registered HTTP API at `/skill-manager/api/*`. The host is plain ESM (no build step); the client is a hand-written `react.createElement` bundle.

```
dsh-skill-manager
├── lib/
│   ├── index.js               host half (plain ESM, no compilation)
│   │   ├── module-level fns    scanning / parsing / CRUD / import / search /
│   │   │                       workspace / session / preset / security gates
│   │   │                       (isValidIdentifier / isAbsolutePath / samePath /
│   │   │                       assertRegisteredWorkspace)
│   │   └── apply()             wires 13 skill_manager_* tools + HTTP routes
│   │                           + skillManager service façade + sessions/
│   │                           agentPresets injection
│   └── client.js               client bundle (__ModuleLoader__ wrapper)
│       ├── SkillManagerPanel     settings: stats strip + two tabs + search +
│       │                         pagination + detail modal
│       ├── WorkspaceSkillsPanel  workspace/session skill panel
│       ├── SkillDetailModal      detail modal: file browser (defaults to SKILL.md) + editor
│       └── SkillRow              shared row component for all three surfaces
├── cordis.patch.yml          bundle patch: mounts the host plugin row
├── test/
│   ├── unit.mjs              Isolated checks with a temporary DSH_HOME
│   └── seed-sample.mjs       sample-skill writer (dev verification)
├── README.md / README-en.md
└── package.json              bundle manifest: exports + dsh.client (v4.1.0)
```

**Core design principle**: a skill's state has a single source of truth — the on-disk directory layout. Skills live in the library (`~/.dsh/skill-manager/library/`, not scanned by the engine), workspace enablement is the whitelist in `<cwd>/.dsh/skills` (the only engine-visible source), session selection sits in a dedicated JSON; every UI and tool reads the same disk facts, so there is never a fork between in-memory state and disk state.

### Three-layer model

```
┌─ Session layer  (Session)     ~/.dsh/skill-manager/sessions/<sessionId>.json
│    follows the workspace by default; an explicit subset may freely pick any library skill
├─ Workspace layer (Workspace)  <cwd>/.dsh/skills/   ← the engine's only scanned workspace root
│    dir symlink/copy → library entry; presence == enabled here
└─ Library layer   (Library)    ~/.dsh/skill-manager/library/  ← pure skill pool, not scanned
                                every user skill lives here; no enable/disable concept
```

**Key semantics**: the library is **not** "globally enabled" — a skill in the library is invisible to every workspace until a workspace checks it into `<cwd>/.dsh/skills` (whitelist). This removes the old-model conflict ("enabled globally but this project doesn't want it"): enablement is decided by each project. The dsh engine only scans the workspace's `.dsh/skills` (project-dsh root) and presets; the library under `~/.dsh/skill-manager/` is never discovered, so the whitelist is enforced natively.

### Key modules

| Module | Responsibility |
| --- | --- |
| `parseSkillDoc / serializeSkillDoc` | skill doc parsing/serialization: YAML frontmatter + body, strips UTF-8 BOM |
| `scanDir / findSkill / searchSkills` | directory scanning, lookup by name, cross-layer full-text search (hit fields + snippet) |
| `importSkillDocs / importSkillZipFromBuffer` | folder batch import / zip import, per-item validation, partial failure tolerated |
| `linkGlobalSkillToWorkspace / unlink…` | workspace enable/disable: directory symlink first, degrades to whole-dir copy (fs.cp) |
| `readSessionConfig / setSessionSkills` | session selection read/write: explicit subset (free pick from the whole library) vs follow-workspace |
| `scanPresetSkills` | reads skills physically bundled inside presets via the `agent-presets` service |
| `normalizeParameters / registerTool` | normalizes tool parameters to standard JSON Schema (equivalent to defineTool) |
| `isValidIdentifier / isAbsolutePath / samePath / assertRegisteredWorkspace` | security gates: identifier whitelist, platform-neutral absolute paths, case-insensitive path equality, writes limited to registered workspaces |
| `SkillManagerPanel / WorkspaceSkillsPanel / SkillDetailModal / SkillRow` | settings + conversation UI, shared row component, detail modal, pagination & sorting |

### Data flow

**List view (/list)**

`scanDir(skillsRoot()) + scanPresetSkills() + listWorkspaces()` collected in parallel and merged into a library → preset array, returned together with the stats strip (library total / preset count / registered workspaces).

**Workspace resolution (/view)**

The client takes the current sessionId from the session store → `/view?sessionId=` → the host resolves the workspace via `ctx.sessions.get(id).header.cwd` (no manual path entry) and auto-registers it; the same response carries the workspace list for the picker, eliminating the stale "no workspaces" race.

**Workspace enablement (/workspace/toggle)**

Whole-directory enablement: prefers `symlink(sourceDir, targetDir, 'dir')` (single copy, edits propagate instantly; degrades automatically when Windows lacks Developer Mode); the fallback is a whole-directory `fs.cp` copy (cross-volume capable). Re-enabling clears the stale entry first, so it is idempotent. Write operations (toggle / file writes / session set) only target **registered workspaces**, preventing crafted HTTP calls from modifying arbitrary paths.

**Session selection (/session/set)**

Toggling any skill pins an explicit subset (`explicit=true`): the host accepts any library skill (the workspace enabled set only defines the *follow* default, it does not restrict an explicit pick); the "↩ back to follow" button restores `explicit=false` with an empty subset, returning the session to the workspace enabled set.

**Search (/search?q=)**

Collects across global (enabled + disabled) / presets / all registered workspaces; case-insensitive substring match on name / description / whenToUse / body; same-name dedup by workspace > global > preset priority; returns hit fields (`why`) and a body snippet (`snippet`).

### Design details

- **Windows cross-volume**: with `~/.dsh` on C: and the workspace on D:, hard links always fail (`EXDEV`); symlinks need Developer Mode/admin rights. The design is therefore *directory symlink first, auto-degrade to whole-dir copy* — both transports behave identically from the outside.
- **Cross-platform deployment** (v4.0): absolute-path checks use `node:path.isAbsolute` (Windows `/` `\`, POSIX `/`, UNC all handled); `samePath` compares case-insensitively on Windows; the client normalizes path separators. Runs on Windows / Linux / macOS.
- Skill and session identifiers are validated. Workspace writes require a registered workspace. The UI checks the size before upload or save. Limits are 2 MB per request body and 50 MB per ZIP, with up to 1,000 entries and 100 MB unpacked.
- Panel errors follow the DSH language. External diagnostics and existing tool responses keep their original text.
- **UTF-8 BOM**: Windows editors often prepend a BOM that breaks the strict `^---` frontmatter delimiter and silently drops the whole frontmatter — `parseSkillDoc` strips it up front.
- **Tool schema**: a bare `parameters` map (`{key: spec}`) is read as a JSON Schema during model projection, yielding `type: null` and a hard error. `registerTool` normalizes every tool to `{type:'object', properties, required}` (equivalent to `defineTool`), so all 13 tools pass validation.
- **Host service façade** (v4.0): `ctx.provide('skillManager', …)` exposes a 17-method programming interface; other plugins `inject: ['skillManager']` — no HTTP or model tools required.
- **Reusing dsh's renderer**: Markdown preview `require`s the seed module `@deepseek-ai/dsh-client-ui-primitives` for the official `MarkdownText` (KaTeX math + syntax-highlighted fences + tables), bundling no markdown library of its own.
- **Preset layer reading (rewritten in v2.0)**: dsh 0.1 kept presets as directories (the `agent-presets` service's `resolvedRoots`); dsh 0.2 removed both (zero hits for `resolvedRoots` runtime-wide, no preset directory, and the registry states it "does not scan directories and does not accept preset paths"). It now reads by **scope**: `agentPresets.acquireScope(id)` → `ctx.skills.list({ scope })`, releasing the lease with `Symbol.asyncDispose` in a `finally`. Attribution comes from the scope, never from `SkillSummary.source` (`SkillSource` has no `'preset'` value; a preset's own bundled skills arrive as `custom` via `customSkillDirs`), so the ambient catalog and anything every preset shares is subtracted, leaving only what that preset actually adds.
- **webServer mounts late (v2.0)**: `dsh-host-webserver` mounts **after** plugin rows apply, so a single `ctx.webServer` read during `apply` silently registers no route. It goes through `ctx.inject(['webServer'], cb)` (runs immediately when the service already exists, later when it appears), guarded by a `panelApiRegistered` flag so it registers exactly once.
- **Teardown must use `ctx.effect` (v2.0)**: dsh 0.2 has **no** `dispose` event (zero hits runtime-wide), so the old `ctx.on('dispose', …)` never ran. That was not just a leak — `webServer.register` **throws** on a duplicate `(kind, path)`, so the first reload / re-enable would have thrown inside `apply` and killed the whole plugin. Route teardown is now registered as `ctx.effect(() => unregisterRoute, label)`.
- **Current-session derivation (v2.0)**: the 0.2 client `sessions.list` snapshot is `{ids, byId, phase, projectionsBySession}` with **no `current`**; the old read left "current session" permanently empty, so the workspace picker never located the session being viewed. It now uses the official derivation: the `byId` row retained by the main view (`retainedBy.mainView > 0`).
- **Engine-visibility query needs a scope (v2.0)**: dsh 0.2 layers the skill catalog by scope, and the base host `skill-filesystem` row is `disabled` in this composition (presets own local discovery), so a scope-less `ctx.skills.list({cwd})` sees **runtime/bundled only** and the "is the workspace whitelist really loaded?" badge could never light up. It now resolves the live Agent's preset-scoped skills service (`agents.get(sessionId)` → `agentPresets.serviceFor(agent, 'skills')`) and falls back to the global registry.
- **No build step**: both halves are plain JS; the client bundle is hand-written `react.createElement`, no JSX/TS/bundler required — install and run.

## Development

### Test the bilingual interface

With Node.js 24, run the commands below from this checkout. Set `CHROME_PATH` to an installed Chrome or Edge executable, or install Playwright's Chromium browser.

```sh
npm install --legacy-peer-deps
npm install --prefix .test-runtime --no-save @deepseek-ai/dsh@0.4.0-rc.2 react@18.3.1 react-dom@18.3.1 playwright
npm test
npm run test:browser
```

The browser test uses the DSH locale service and isolated skill data. It checks live switching with an open filter, an unsaved file, a GitHub error and a populated session. Set `DSH_UI_RUNTIME` to reuse an existing test project, `DSH_LOCALE_MODULE` for a specific DSH locale client file and `SKM_HOST_THEME` for an exported theme stylesheet.

```sh
npm test                       # Runs both suites below
node test/unit.mjs             # Isolated checks in a temporary DSH_HOME
node --test test/*.test.mjs    # Integration, compatibility and localization tests
```

`test/manifest-compat.test.mjs` catches the class of failures unit tests cannot see — all of them **silent**:
a peer range the runtime does not satisfy makes dsh skip the whole bundle, `webServer` in the top-level
`inject` keeps the plugin pending forever in a composition without a web server, `ctx.on('dispose')` does
not exist in 0.2 (so a reload throws `duplicate route`), `resolvedRoots` is gone, and the client snapshot
has no `current` field. After touching peers / injects / the client half / the preset layer, **make it green
before restarting**.

- All file operations are module-level functions testable without a live runtime; `apply()` only works during assembly. The manifest guard really runs one `apply()` against a fake ctx: it registers the route, replays the injection, runs every `ctx.effect` disposer, and calls `/skill-manager/api/view` to check the session-scope resolution.
- **Local-dev mode** (changes take effect on restart): the `test` profile already `link:`s this directory, so just restart it.
- **Release**: `git tag vX.Y.Z && git push origin vX.Y.Z` → GitHub Actions runs the tests, publishes to npm, and actively force-syncs the Taobao mirror. Full steps (including how to update the `web` and `desktop` profiles) are in [docs/RELEASE.md](docs/RELEASE.md); how to pick a version is in [docs/VERSIONING.md](docs/VERSIONING.md).

## License

MIT
