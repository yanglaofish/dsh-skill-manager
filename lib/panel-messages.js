// The original error string is part of the tool, service and HTTP contracts.
// Most messages were Chinese. Keep an explicit legacy template for the others.
export const messages = {
  // Panel requests, workspaces and sessions
  routeMissing: { zh: '找不到请求的接口', en: 'Endpoint not found.', legacy: 'not found' },
  requestTooLarge: { zh: '请求体过大（上限 {limit} MB）', en: 'Request exceeds the {limit} MB limit.' },
  invalidContent: { zh: '文件内容必须是字符串', en: 'File content must be a string.', legacy: 'content must be a string' },
  invalidCwd: {
    zh: '工作区必须使用绝对路径（Windows: C:\\…；Linux/macOS: /…）',
    en: 'Use an absolute workspace path (Windows C:\\… or Linux/macOS /…).',
    legacy: 'invalid cwd: 绝对路径是必需的（Windows: C:\\…；Linux/macOS: /…）',
  },
  absoluteCwd: {
    zh: '工作区路径必须是绝对路径：{cwd}', en: 'The workspace path {cwd} must be absolute.',
    legacy: 'invalid cwd (absolute path required): {cwd}',
  },
  unregisteredWorkspace: {
    zh: '工作区未登记：{cwd}', en: 'Workspace {cwd} is not registered.', legacy: 'workspace not registered: {cwd}',
  },
  unregisteredOldWorkspace: {
    zh: '原工作区未登记：{cwd}', en: 'The original workspace {cwd} is not registered.', legacy: 'workspace {cwd} not registered',
  },
  destinationConfigured: { zh: '目标工作区已有技能包配置', en: 'The destination workspace already has a package configuration.' },
  registryStructure: { zh: '登记文件结构损坏', en: 'The workspace registry has an invalid structure.' },
  registryUnreadable: {
    zh: '工作区登记文件无法读取或 JSON 损坏：{reason}',
    en: 'The workspace registry is unreadable or contains invalid JSON · {reason}',
  },
  presetReadOnly: {
    zh: '不能在工作区中管理预设技能 {name}', en: 'Preset skill {name} cannot be managed in a workspace.',
    legacy: 'preset skill {name} is not workspace-manageable',
  },
  workspaceConflict: {
    zh: '工作区存在同名独立版本，请先处理冲突',
    en: 'This workspace has a separate skill with the same name. Resolve the conflict first.',
  },
  workspaceConflictName: { zh: '工作区存在同名独立版本 · {name}', en: 'The workspace has a separate copy of {name}.' },
  enableFailed: { zh: '启用失败：{reason}', en: 'Could not enable the skill · {reason}', legacy: 'enable failed: {reason}' },
  globalToggleRemoved: {
    zh: '全局启用/停用已移除：技能在当前工作区是否可用请用工作区技能面板勾选（library 为纯技能池，启用跟随项目）',
    en: 'Global toggles have been removed. Use the workspace Skills panel to choose which library skills are active in each project.',
  },
  sessionId: { zh: '会话 ID 非法', en: 'Invalid session ID.' },
  sessionSetId: { zh: '会话 ID 非法', en: 'Invalid session ID.', legacy: 'sessionId 非法' },
  sessionCwd: { zh: 'cwd 必须为工作区绝对路径', en: 'Set cwd to the absolute path of the workspace.' },
  sessionStructure: { zh: '会话选择结构损坏', en: 'The session selection has an invalid structure.' },
  sessionFields: { zh: '会话选择字段类型损坏', en: 'The session selection has invalid field types.' },
  sessionUnreadable: { zh: '会话选择文件无法读取：{reason}', en: 'Cannot read the session selection file · {reason}' },

  // Skill lookup, editing and storage
  skillMissing: { zh: '找不到技能 {name}', en: 'Skill {name} not found.', legacy: 'skill {name} not found' },
  invalidName: { zh: '技能名称无效', en: 'Invalid skill name.', legacy: 'invalid skill name' },
  skillName: { zh: '技能 name 必须为 kebab-case', en: 'The skill name must use kebab-case.' },
  directoryRequired: { zh: '只支持目录形式技能', en: 'Only folder-based skills are supported.' },
  folderRequired: { zh: '只支持目录形式技能（文件夹 + SKILL.md）', en: 'Only skills in a folder with a SKILL.md file are supported.' },
  browseSingleFile: { zh: '该技能为旧单文件形式，仅支持目录形式技能的文件浏览', en: 'The file browser is unavailable for legacy single-file skills.' },
  readSingleFile: { zh: '单文件技能不支持文件读取（目录形式已统一）', en: 'Reading individual files requires a folder-based skill.' },
  writeSingleFile: { zh: '单文件技能不支持文件写入（目录形式已统一）', en: 'Writing individual files requires a folder-based skill.' },
  fileRead: { zh: '无法读取 {path}', en: 'Cannot read {path}', legacy: 'cannot read {path}' },
  fileWrite: { zh: '无法写入 {path}：{reason}', en: 'Cannot write {path} · {reason}', legacy: 'cannot write {path}: {reason}' },
  localMissing: { zh: '工作区技能已不存在，请刷新后重试', en: 'This skill is no longer in the workspace. Refresh and try again.' },
  fileSize: { zh: '文件超过 2MB 保存上限', en: 'The file exceeds the 2 MB save limit.' },
  renamePackaged: { zh: '该技能属于技能包。请先从包中移除，再更改 name。', en: 'Remove this skill from its package before changing its name.' },
  renameDuplicate: { zh: '技能库中已有同名技能，请使用其他 name。', en: 'A skill in the library already uses this name. Choose another name.' },
  writeLock: {
    zh: '等待技能库写锁超时：{path}。若持锁进程已退出，请确认后移除该锁文件再重试。',
    en: 'Timed out waiting for the library write lock at {path}. Remove the lock file and retry only after confirming the process that held it has exited.',
  },
  relativePath: { zh: '仅允许技能目录内的相对路径', en: 'Use a relative path inside the skill folder.' },
  invalidPath: { zh: '非法技能文件路径', en: 'Invalid skill file path.' },
  pathOutside: { zh: '文件路径超出技能目录', en: 'The file path is outside the skill folder.' },
  folderLinkOutside: { zh: '目录链接超出技能目录', en: 'The folder link points outside the skill folder.' },
  fileLinkOutside: { zh: '文件链接超出技能目录', en: 'The file link points outside the skill folder.' },
  backupOutside: { zh: '备份目标不在预期目录内', en: 'The backup target is outside the expected folder.' },
  backupLink: { zh: '备份目录不能是外部链接', en: 'The backup folder cannot link to an external location.' },
  replacementOutside: { zh: '替换目标不在预期目录内', en: 'The replacement target is outside the expected folder.' },
  rollbackFailed: {
    zh: '替换失败且回滚失败，原版本保留于 {backup}：{reason}',
    en: 'Replacement and rollback failed. The original version is saved at {backup} · {reason}',
  },

  // Local imports
  importFailed: { zh: '导入失败，原版本未覆盖：{reason}', en: 'Import failed. The original version was preserved · {reason}' },
  noFiles: { zh: '未收到技能文件', en: 'No skill files received.', legacy: 'no skill files received' },
  importNameConflict: { zh: '技能名与已有目录冲突 · {name}', en: 'The skill name {name} conflicts with an existing folder.' },
  packagePath: { zh: '技能包包含非法文件路径：{path}', en: 'The package contains an invalid path · {path}' },
  duplicateFile: { zh: '技能包存在重复文件：{path}', en: 'The package lists {path} more than once.' },
  expandedSize: { zh: '技能目录解包后过大（>{limit}MB）', en: 'The extracted skill folder exceeds {limit} MB.' },
  emptyZip: { zh: '空文件（zip 包为空）', en: 'The ZIP file is empty.' },
  zipSize: { zh: 'zip 超过 50MB 上传上限', en: 'The ZIP file exceeds the 50 MB upload limit.' },
  zipEntries: { zh: 'zip 包含条目过多（>1000）', en: 'The ZIP file contains more than 1,000 entries.' },
  expandedZip: { zh: 'zip 解包后过大（>100MB）', en: 'The extracted ZIP file exceeds 100 MB.' },
  zipPath: { zh: 'zip 包含非法文件路径', en: 'The ZIP file contains an invalid path.' },
  zipSkillMissing: { zh: 'zip 根目录须包含 SKILL.md 文件', en: 'Include a SKILL.md file at the root of the ZIP archive.' },
  zipMultiple: { zh: 'ZIP 包含多个技能，请从「技能包」选择「导入 ZIP」', en: 'This ZIP contains multiple skills. Choose Import ZIP under Skill Packages.' },
  documentName: { zh: 'SKILL.md 须声明 kebab-case 的 name', en: 'SKILL.md must declare a name in kebab-case.' },
  folderEntries: { zh: '技能目录包含条目过多（>1000）', en: 'The skill folder contains more than 1,000 entries.' },
  folderSkillMissing: { zh: '技能目录缺少 SKILL.md', en: 'The skill folder is missing SKILL.md.' },
  emptyDocument: { zh: 'SKILL.md 为空', en: 'SKILL.md is empty.' },
  missingName: { zh: 'frontmatter 缺少 kebab-case 的 name', en: 'The frontmatter must include a name in kebab-case.' },
  missingDescription: { zh: 'frontmatter 缺少非空 description', en: 'The frontmatter must include a nonempty description.' },
  missingBody: { zh: '正文为空，不是有效技能', en: 'The skill is invalid because its body is empty.' },

  // Packages
  packageName: {
    zh: '请输入 1 到 64 个字符的包名，不能包含路径分隔符或控制字符',
    en: 'Enter a package name of 1 to 64 characters without path separators or control characters.',
  },
  repositoryLabel: { zh: '仓库来源请填写 owner/repo 或 GitHub 仓库地址', en: 'Enter owner/repo or a GitHub repository URL as the source.' },
  packageIndex: { zh: '技能包索引损坏，请检查 skill-manager/packages.json', en: 'The package index is corrupt. Check skill-manager/packages.json.' },
  packageSelection: { zh: '技能包选择损坏', en: 'The package selection is corrupt.' },
  memberMissing: { zh: '技能已不在库中，需先调整包成员 · {name}', en: '{name} is no longer in the library. Update the package members first.' },
  packageMissing: { zh: '技能包不存在，请刷新', en: 'This package no longer exists. Refresh the list.' },
  duplicatePackage: { zh: '已存在同名技能包', en: 'A package with this name already exists.' },
  selectMembers: { zh: '请选择包成员', en: 'Select the skills to include in this package.' },
  libraryOnly: { zh: '仅可选择技能库中存在的用户技能', en: 'Only user skills in the library can be selected.' },
  toggleTarget: { zh: '请指定启用状态和工作区', en: 'Specify a workspace and whether to enable the package.' },
  emptyPackage: { zh: '请先添加技能', en: 'Add skills to the package first.' },
  membersRemoved: { zh: '包中有技能已移出技能库，请编辑成员', en: 'Some skills are no longer in the library. Edit the package members.' },
  fileCount: { zh: '技能包需要 1 到 1000 个文件', en: 'A package must contain 1 to 1,000 files.' },
  fileInvalid: { zh: '文件路径或内容无效', en: 'Invalid file path or content.' },
  folderSize: { zh: '文件夹过大', en: 'The folder is too large.' },
  packageSkillMissing: { zh: '文件夹中没有 SKILL.md', en: 'No SKILL.md found in this folder.' },
  memberLimit: { zh: '单包最多导入 200 个技能', en: 'Import up to 200 skills per package.' },
  duplicateMember: { zh: '包内存在重复技能 · {name}', en: 'The package contains multiple skills named {name}.' },
  folderExists: { zh: '同名目录已存在 · {name}', en: 'A folder named {name} already exists.' },

  // GitHub previews, downloads and updates
  githubOnly: { zh: '只有关联 GitHub 的技能包可检查更新', en: 'Only packages linked to GitHub can check for updates.' },
  previewExpired: { zh: '预览过期或仓库已变化，请重新检查', en: 'The preview expired or the repository changed. Check again.' },
  selectSkills: { zh: '请选择需要导入或更新的技能', en: 'Select the skills to import or update.' },
  repoChanged: { zh: '仓库已变化，请重新检查', en: 'The repository changed. Check again.' },
  unknownSkill: { zh: '选择中包含未知技能', en: 'The selection contains an unknown skill.' },
  sourceChanged: { zh: '仓库来源已变，请重新检查', en: 'The repository source changed. Check again.' },
  localChanged: { zh: '本地状态变化或存在冲突，请重新检查 · {name}', en: 'Local changes or conflicts detected for {name}. Check again.' },
  githubUrl: {
    zh: '请填写公开 GitHub 仓库链接或 owner/repo，目录链接需包含分支名和路径',
    en: 'Enter a public GitHub repository URL or owner/repo. For a folder URL, include the branch and path.',
  },
  githubFileUrl: { zh: '文件链接必须指向 SKILL.md', en: 'The file URL must point to SKILL.md.' },
  githubFolder: { zh: 'GitHub 目录路径无效', en: 'Invalid GitHub folder path.' },
  invalidSource: { zh: '仓库来源无效', en: 'Invalid repository source.' },
  githubNetwork: {
    zh: '访问 {host} 失败，请检查网络或代理 · {reason}',
    en: 'Could not reach {host}. Check your network or proxy settings · {reason}',
  },
  githubMissing: { zh: 'GitHub 路径不存在或仓库非公开', en: 'The GitHub path does not exist or the repository is private.' },
  githubDenied: { zh: 'GitHub 拒绝访问或请求已达限额，请稍后重试', en: 'GitHub denied access or the request limit was reached. Try again later.' },
  githubDownload: { zh: 'GitHub 下载失败 · HTTP {status}', en: 'GitHub download failed (HTTP {status}).' },
  githubSize: { zh: 'GitHub 文件超过大小限制', en: 'The GitHub file exceeds the size limit.' },
  githubVerification: { zh: 'GitHub 文件校验失败 · {path}', en: 'Could not verify the GitHub file {path}.' },
  githubTree: { zh: 'GitHub 返回的目录不完整，已停止导入', en: 'Import stopped because GitHub returned an incomplete file list.' },
  githubScope: {
    zh: '请缩小导入范围，最多 100 个技能，每份 SKILL.md 不超过 1 MB',
    en: 'Narrow the import to 100 skills or fewer. Each SKILL.md file must be at most 1 MB.',
  },
  githubSkillMissing: { zh: '该目录中没有找到 SKILL.md', en: 'No SKILL.md found in this repository folder.' },
  githubPath: {
    zh: '技能目录包含链接、重复文件或不支持的路径 · {path}',
    en: 'The skill folder contains a link, duplicate file or unsupported path · {path}',
  },
  githubDocument: { zh: '技能需要有效的 name、description 和正文 · {path}', en: 'The skill in {path} needs a valid name, description and body.' },
  githubDuplicate: { zh: '仓库中有同名技能，请使用具体子目录链接', en: 'Several skills share a name. Use a link to a specific subfolder.' },
  githubSelectionSize: { zh: '选中内容超过 8000 个文件或 160 MB，请分次导入', en: 'The selection exceeds 8,000 files or 160 MB. Import in smaller batches.' },
  githubArchiveSize: { zh: 'GitHub 压缩包条目过多', en: 'The GitHub archive contains too many entries.' },
  githubArchiveFile: { zh: 'GitHub 压缩包缺少文件或长度不一致 · {path}', en: 'In the GitHub archive, {path} is missing or has the wrong size.' },
  extraFiles: { zh: '本地包含额外文件或链接', en: 'The local folder contains extra files or links.' },
};

// Only owned objects carry translations. Keep them out of JSON written to
// disk, logs and tool responses, even when the same operations serve the UI.
const panelFields = new WeakMap();

export function errMsg(err) {
  return err instanceof Error ? err.message : String(err);
}

export function managerError(key, params = {}) {
  const { zh, en, legacy = zh } = messages[key];
  // Replace each placeholder once. Names, paths and external diagnostics
  // are literal data. A nested manager error supplies its own translation.
  const render = (text, lang) => text.replace(/\{(\w+)\}/g, (_, name) => {
    const value = params[name];
    return panelFields.get(value)?.errorI18n?.[lang] ?? errMsg(value);
  });
  const error = new Error(render(legacy));
  panelFields.set(error, { errorI18n: { zh: render(zh, 'zh'), en: render(en, 'en') } });
  return error;
}

export function copyPanelFields(from, to) {
  if (panelFields.has(from)) panelFields.set(to, panelFields.get(from));
  return to;
}

export function errorResult(error, fields = { ok: false }) {
  return copyPanelFields(error, { ...fields, error: errMsg(error) });
}

export function failure(key, params, fields) {
  return errorResult(managerError(key, params), fields);
}

export function fallbackPreset(preset, en, zh = preset.label) {
  if (en) panelFields.set(preset, { labelI18n: { zh, en } });
  return preset;
}

export function forPanel(value) {
  const fields = panelFields.get(value);
  return fields ? { ...value, ...fields } : value;
}
