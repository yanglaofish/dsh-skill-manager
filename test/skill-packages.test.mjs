import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import AdmZip from 'adm-zip';
import * as manager from '../lib/index.js';

const doc = (name, text = 'Example') => '---\nname: ' + name + '\ndescription: example\n---\n' + text;
async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-pkg-'));
  const env = ['DSH_HOME', 'DSH_AGENTS_HOME', 'DSH_PROFILE_DIR', 'DSH_PROFILE'].map(k => [k, process.env[k]]);
  t.after(async () => {
    for (const [k, v] of env) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await rm(home, { recursive: true, force: true });
  });
  process.env.DSH_HOME = home;
  process.env.DSH_AGENTS_HOME = join(home, 'agents');
  process.env.DSH_PROFILE_DIR = join(home, 'web');
  const cwd = join(home, 'project');
  await mkdir(join(cwd, '.git'), { recursive: true });
  await manager.registerWorkspace(cwd);
  const docs = ['code-review', 'lint', 'test-api', 'notes'].map(name => ({ content: doc(name) }));
  await manager.importSkillDocs(docs);
  return { cwd, home };
}

async function save(name, members, id) {
  const r = await manager.savePackage({ id, name, members });
  assert.equal(r.ok, true, r.error);
  return r.package.id;
}
async function toggle(cwd, id, enable, sessionId = '') {
  const r = await manager.togglePackage({ cwd, id, enable, sessionId });
  assert.equal(r.ok, true, r.error);
}
const active = async cwd => (await manager.listWorkspaceSkills(cwd)).map(s => s.name).sort();
const session = async id => (await manager.readSessionConfig(id)).enabled.sort();

test('库中技能只有一份，共享的 code-review 在最后一个包关闭后才停用', async t => {
  const { cwd } = await fixture(t);
  const view = await manager.sessionSkillView('', cwd);
  assert.deepEqual(view.packages, []);
  const a = await save('前端开发', ['lint', 'code-review', 'lint']);
  const b = await save('后端开发', ['test-api', 'code-review']);
  assert.deepEqual(await active(cwd), []);
  await Promise.all([toggle(cwd, a, true), toggle(cwd, b, true)]);
  const selected = await manager.sessionSkillView('', cwd);
  assert.deepEqual(selected.packages.map(p => [p.name, p.active, p.members.length]), [['前端开发', true, 2], ['后端开发', true, 2]]);
  assert.equal(selected.skills.filter(s => s.name === 'code-review').length, 1);
  assert.deepEqual(await active(cwd), ['code-review', 'lint', 'test-api']);
  await toggle(cwd, a, false);
  assert.deepEqual(await active(cwd), ['code-review', 'test-api']);
  await toggle(cwd, b, false);
  assert.deepEqual(await active(cwd), []);
  assert.deepEqual((await readdir(manager.skillsRoot())).sort(), ['code-review', 'lint', 'notes', 'test-api']);
});

test('手动启用、手动例外、同一项目子目录及其他工作区彼此独立', async t => {
  const { home, cwd } = await fixture(t);
  const sub = join(cwd, 'client'), other = join(home, 'other');
  for (const dir of [sub, other]) { await mkdir(dir); await manager.registerWorkspace(dir); }
  await manager.linkGlobalSkillToWorkspace(cwd, 'code-review');
  const id = await save('项目', ['code-review', 'lint']);
  await toggle(sub, id, true);
  assert.equal((await manager.sessionSkillView('', cwd)).packages[0].active, true);
  assert.deepEqual(await active(other), []);
  await manager.unlinkGlobalSkillFromWorkspace(cwd, 'lint');
  assert.equal((await manager.sessionSkillView('', sub)).packages[0].enabledCount, 1);
  await save('开发', ['code-review', 'lint', 'test-api'], id);
  assert.deepEqual(await active(cwd), ['code-review', 'test-api']);
  await toggle(cwd, id, false);
  assert.deepEqual(await active(cwd), ['code-review']);
});

test('工作区取消包成员后，会话首次手动勾回的成员在会话关包后保留', async t => {
  const { cwd } = await fixture(t);
  const id = await save('开发', ['lint', 'notes']);
  await toggle(cwd, id, true);
  await manager.unlinkGlobalSkillFromWorkspace(cwd, 'lint');
  await manager.setSessionSkills('own', cwd, ['lint', 'notes']);
  await toggle(cwd, id, false, 'own');
  assert.deepEqual(await session('own'), ['lint']);
  assert.deepEqual(await active(cwd), ['notes']);
});

test('会话开包时若同名独立版本会优先加载，则拒绝切换并保存原选择', async t => {
  const { cwd } = await fixture(t);
  const id = await save('开发', ['lint', 'notes']);
  const target = join(cwd, '.dsh', 'skills', 'lint');
  await mkdir(target, { recursive: true });
  await writeFile(join(target, 'SKILL.md'), doc('lint', 'local changes'));
  await manager.setSessionSkills('one', cwd, ['code-review']);
  const result = await manager.togglePackage({ cwd, id, enable: true, sessionId: 'one' });
  assert.equal(result.ok, false);
  assert.match(result.error, /同名独立版本/);
  assert.deepEqual(await session('one'), ['code-review']);
});

function mockFs(t, key, fn) {
  const mocked = t.mock.method(fs, key, fn);
  syncBuiltinESMExports();
  t.after(() => { mocked.mock.restore(); syncBuiltinESMExports(); });
}

for (const action of ['关闭', '删除']) {
  test('共享项目副本改动后仍可' + action + '两个包，保留修改且不重新认领', async t => {
    const { cwd, home } = await fixture(t);
    mockFs(t, 'symlink', async () => { throw new Error('no symlinks'); });
    const a = await save('前端', ['code-review', 'lint']);
    const b = await save('后端', ['code-review', 'test-api']);
    await toggle(cwd, a, true);
    await toggle(cwd, b, true);
    const file = join(cwd, '.dsh/skills/code-review/SKILL.md');
    const stamp = async () => {
      const index = JSON.parse(await readFile(join(home, 'skill-manager/packages.json'), 'utf8'));
      return Object.values(index.workspaces)[0].copies['code-review'];
    };
    const original = await stamp();
    assert.ok(original);
    const edited = doc('code-review', '项目独立修改');
    await writeFile(file, edited);
    const remove = async id => {
      if (action === '关闭') return toggle(cwd, id, false);
      const result = await manager.deletePackage(id);
      assert.equal(result.ok, true, result.error);
    };
    await remove(a);
    assert.deepEqual(await active(cwd), ['code-review', 'test-api']);
    assert.equal(await stamp(), original);
    await manager.editSkill('code-review', { body: '库更新' });
    assert.equal(await readFile(file, 'utf8'), edited);
    await remove(b);
    assert.deepEqual(await active(cwd), ['code-review']);
    assert.equal(await readFile(file, 'utf8'), edited);
    assert.ok((await manager.sessionSkillView('', cwd)).packages.every(p => !p.active));
    if (action === '关闭') {
      const result = await manager.togglePackage({ cwd, id: a, enable: true });
      assert.equal(result.ok, false);
      assert.match(result.error, /同名独立版本/);
    }
  });
}

test('一个包内改过的副本不阻塞其他包的启停和改成员，显式新增的冲突仍拦截', async t => {
  const { cwd } = await fixture(t);
  mockFs(t, 'symlink', async () => { throw new Error('no symlinks'); });
  const a = await save('前端', ['lint']);
  const b = await save('后端', ['notes']);
  await toggle(cwd, a, true);
  const item = join(cwd, '.dsh/skills/lint/SKILL.md');
  await writeFile(item, doc('lint', '独立内容'));
  await toggle(cwd, b, true);
  await save('后端', ['test-api'], b);
  assert.deepEqual(await active(cwd), ['lint', 'test-api']);
  const conflict = await manager.savePackage({ id: b, name: '后端', members: ['test-api', 'lint'] });
  assert.equal(conflict.ok, false);
  assert.match(conflict.error, /同名独立版本/);
  await toggle(cwd, b, false);
  await toggle(cwd, a, false);
  assert.deepEqual(await active(cwd), ['lint']);
  assert.equal(await readFile(item, 'utf8'), doc('lint', '独立内容'));
});

test('没有软链接权限时，包副本跟随库内编辑和重新导入，关闭时保留改过的项目副本', async t => {
  const { cwd } = await fixture(t);
  mockFs(t, 'symlink', async () => { throw Object.assign(new Error('no symlinks'), { code: 'EPERM' }); });
  const id = await save('开发', ['lint', 'notes']);
  await toggle(cwd, id, true);
  const file = name => join(cwd, '.dsh', 'skills', name, 'SKILL.md');
  assert.equal((await fs.lstat(join(cwd, '.dsh', 'skills', 'lint'))).isSymbolicLink(), false);
  await manager.editSkill('lint', { body: '库版本二' });
  assert.match(await readFile(file('lint'), 'utf8'), /库版本二/);
  await manager.writeSkillFile('lint', 'SKILL.md', doc('lint', '库版本三'));
  assert.match(await readFile(file('lint'), 'utf8'), /库版本三/);
  await writeFile(file('notes'), doc('notes', '工作区自定义'));
  await manager.importSkillDocs([{ content: doc('lint', '库版本四') }, { content: doc('notes', '新版本') }]);
  assert.match(await readFile(file('lint'), 'utf8'), /库版本四/);
  assert.match(await readFile(file('notes'), 'utf8'), /工作区自定义/);
  await toggle(cwd, id, false);
  assert.deepEqual(await active(cwd), ['notes']);
});

test('编辑其他项目的独立目录链接不会污染托管副本，库链接仍能同步', async t => {
  const { cwd, home } = await fixture(t);
  const link = fs.symlink;
  mockFs(t, 'symlink', async () => { throw new Error('no symlinks'); });
  const id = await save('开发', ['lint']);
  await toggle(cwd, id, true);
  const copy = join(cwd, '.dsh/skills/lint/SKILL.md');
  const independent = join(home, 'external');
  await mkdir(independent);
  await writeFile(join(independent, 'SKILL.md'), doc('lint', '项目内容'));
  for (const [target, text] of [[independent, '独立编辑'], [join(manager.skillsRoot(), 'lint'), '库链接编辑']]) {
    const project = join(home, text);
    await mkdir(join(project, '.dsh/skills'), { recursive: true });
    await manager.registerWorkspace(project);
    await link(target, join(project, '.dsh/skills/lint'), process.platform === 'win32' ? 'junction' : 'dir');
    const result = await manager.writeSkillFile('lint', 'SKILL.md', doc('lint', text), project);
    assert.equal(result.ok, true, result.error);
    assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), doc('lint', text));
    assert.equal(await readFile(copy, 'utf8'), doc('lint', target === independent ? 'Example' : text));
  }
});

test('停包清理指回库的断链，恢复库文件时不会自行启用，也不会删除其他链接', async t => {
  const { cwd, home } = await fixture(t);
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  const link = fs.symlink;
  mockFs(t, 'symlink', (from, to) => link(from, to, type));
  assert.ok((await manager.editSkill('code-review', { frontmatter: { name: 'renamed' } })).ok);
  const id = await save('开发', ['lint', 'notes', 'test-api', 'renamed']);
  await toggle(cwd, id, true);
  const dir = join(cwd, '.dsh/skills');
  const missing = join(manager.skillsRoot(), 'lint');
  const renamed = join(manager.skillsRoot(), 'code-review');
  await rename(missing, join(home, 'stored'));
  await rename(renamed, join(home, 'stored-renamed'));
  await rename(join(dir, 'notes'), join(home, 'previous-link'));
  const foreign = join(home, 'other-link-target');
  await mkdir(foreign);
  await link(foreign, join(dir, 'notes'), type);
  await rename(foreign, join(home, 'moved-target'));
  assert.deepEqual(await active(cwd), ['test-api']);
  await toggle(cwd, id, false);
  await rename(join(home, 'stored'), missing);
  await rename(join(home, 'stored-renamed'), renamed);
  assert.deepEqual(await active(cwd), []);
  await assert.rejects(fs.lstat(join(dir, 'lint')), { code: 'ENOENT' });
  await assert.rejects(fs.lstat(join(dir, 'renamed')), { code: 'ENOENT' });
  assert.ok((await fs.lstat(join(dir, 'notes'))).isSymbolicLink());
});

test('清理消失的工作区后，同路径的新项目不会继承旧包或自动启用新增成员', async t => {
  const { cwd, home } = await fixture(t);
  const id = await save('开发', ['lint']);
  await toggle(cwd, id, true);
  await rename(cwd, join(home, 'moved-away'));
  assert.deepEqual(await manager.listWorkspaces(), []);
  await mkdir(join(cwd, '.git'), { recursive: true });
  await manager.registerWorkspace(cwd);
  assert.equal((await manager.sessionSkillView('', cwd)).packages[0].active, false);
  await save('开发', ['lint', 'notes'], id);
  assert.deepEqual(await active(cwd), []);
});

test('旧版已清空登记但遗留包配置时，重新登记空项目不沿用旧选择', async t => {
  const { cwd, home } = await fixture(t);
  const id = await save('开发', ['lint']);
  await toggle(cwd, id, true);
  await rename(cwd, join(home, 'moved-away'));
  await writeFile(join(home, 'skill-manager/workspaces.json'), JSON.stringify({ registrations: {} }));
  await mkdir(cwd);
  await manager.registerWorkspace(cwd);
  await save('开发', ['lint', 'notes'], id);
  assert.deepEqual(await active(cwd), []);
  assert.equal((await manager.sessionSkillView('', cwd)).packages[0].active, false);
});

test('暂时无权访问的项目不丢失登记与包配置', async t => {
  const { cwd } = await fixture(t);
  const id = await save('开发', ['lint']);
  await toggle(cwd, id, true);
  const original = fs.stat;
  let restricted = true;
  mockFs(t, 'stat', async (path, ...args) => {
    if (path === cwd && restricted) throw Object.assign(new Error('access denied'), { code: 'EACCES' });
    return original(path, ...args);
  });
  assert.deepEqual(await manager.listWorkspaces(), []);
  restricted = false;
  assert.deepEqual((await manager.listWorkspaces()).map(it => it.cwd), [cwd]);
  assert.equal((await manager.sessionSkillView('', cwd)).packages[0].active, true);
});

test('同一项目的一个登记目录消失不影响其他目录的包配置', async t => {
  const { cwd, home } = await fixture(t);
  const sub = join(cwd, 'sub');
  await mkdir(sub);
  await manager.registerWorkspace(sub);
  const id = await save('开发', ['lint']);
  await toggle(sub, id, true);
  await rename(sub, join(home, 'removed-sub'));
  assert.deepEqual((await manager.listWorkspaces()).map(it => it.cwd), [cwd]);
  assert.equal((await manager.sessionSkillView('', cwd)).packages[0].active, true);
  await save('开发', ['lint', 'notes'], id);
  assert.deepEqual(await active(cwd), ['lint', 'notes']);
});

test('升级旧包索引时核实复制回退，编辑和关包继续生效', async t => {
  const { home, cwd } = await fixture(t);
  mockFs(t, 'symlink', async () => { throw new Error('no symlinks'); });
  const id = await save('开发', ['lint', 'notes']);
  await toggle(cwd, id, true);
  const file = join(home, 'skill-manager', 'packages.json');
  const old = JSON.parse(await readFile(file, 'utf8'));
  for (const state of Object.values(old.workspaces)) delete state.copies;
  await writeFile(file, JSON.stringify(old));
  await manager.editSkill('lint', { body: '升级后的编辑' });
  assert.match(await readFile(join(cwd, '.dsh/skills/lint/SKILL.md'), 'utf8'), /升级后的编辑/);
  await manager.editSkill('notes', { body: '第二个旧成员' });
  assert.match(await readFile(join(cwd, '.dsh/skills/notes/SKILL.md'), 'utf8'), /第二个旧成员/);
  await toggle(cwd, id, false);
  assert.deepEqual(await active(cwd), []);
});

test('通过链接启用的包成员从目录覆盖后，关包仍会撤掉链接', async t => {
  const { cwd } = await fixture(t);
  const link = fs.symlink;
  mockFs(t, 'symlink', (from, to) => link(from, to, process.platform === 'win32' ? 'junction' : 'dir'));
  const id = await save('开发', ['lint']);
  await toggle(cwd, id, true);
  assert.ok((await fs.lstat(join(cwd, '.dsh/skills/lint'))).isSymbolicLink());
  const { results } = await manager.importSkillDocs([{ source: 'demo/lint', content: doc('lint', '更新') }]);
  assert.ok(results[0].ok);
  await toggle(cwd, id, false);
  assert.deepEqual(await active(cwd), []);
});

test('扫描迁移时保留已改名的包成员占用的原目录和待迁移的独立源文件', async t => {
  const { cwd } = await fixture(t);
  assert.equal((await manager.editSkill('lint', { frontmatter: { name: 'renamed' } })).ok, true);
  const id = await save('开发', ['renamed']);
  await toggle(cwd, id, true);
  const src = join(manager.agentsHomeDir(), 'skills', 'lint');
  await mkdir(src, { recursive: true });
  await writeFile(join(src, 'SKILL.md'), doc('lint', '独立源'));
  assert.ok((await manager.listUnmanagedSkills()).some(it => it.name === 'lint'));
  const result = await manager.importUnmanagedSkills();
  assert.deepEqual(result.conflicts, ['lint']);
  assert.deepEqual(result.imported, []);
  assert.deepEqual(result.removed, []);
  assert.equal(await readFile(join(src, 'SKILL.md'), 'utf8'), doc('lint', '独立源'));
  assert.equal((await manager.findSkill('renamed')).body.trim(), 'Example');
  assert.deepEqual(await active(cwd), ['renamed']);
  await toggle(cwd, id, false);
  assert.deepEqual(await active(cwd), []);
});

test('独立导入不会创建同名的第二个目录或替换已改名的其他技能', async t => {
  await fixture(t);
  await manager.editSkill('lint', { frontmatter: { name: 'new-name' } });
  const { results } = await manager.importSkillDocs([{ content: doc('new-name') }, { content: doc('lint') }]);
  assert.deepEqual(results.map(r => r.ok), [false, false]);
  assert.equal((await manager.findSkill('new-name')).body.trim(), 'Example');
  assert.equal(await manager.findSkill('lint'), undefined);
});

test('库外部更新后关包，仅移除仍匹配原始快照的托管副本', async t => {
  const { cwd } = await fixture(t);
  mockFs(t, 'symlink', async () => { throw new Error('no symlinks'); });
  const id = await save('开发', ['lint', 'notes']);
  await toggle(cwd, id, true);
  await writeFile(join(manager.skillsRoot(), 'lint', 'SKILL.md'), doc('lint', '库外部改动'));
  await writeFile(join(cwd, '.dsh', 'skills', 'notes', 'SKILL.md'), doc('notes', '工作区改动'));
  await toggle(cwd, id, false);
  assert.deepEqual(await active(cwd), ['notes']);
});

test('来源索引写入失败时，单技能 ZIP 和目录导入回滚旧内容并保留逐项结果', async t => {
  const { home } = await fixture(t);
  const original = fs.rename;
  mockFs(t, 'rename', async (from, to) => {
    if (to === join(home, 'skill-manager', 'packages.json')) throw new Error('index write failed');
    return original(from, to);
  });
  const zip = new AdmZip();
  zip.addFile('demo/lint/SKILL.md', Buffer.from(doc('lint', '替换')));
  assert.equal((await manager.importSkillZipFromBuffer(zip.toBuffer())).ok, false);
  assert.equal((await manager.findSkill('lint')).body.trim(), 'Example');
  const result = await manager.importSkillDocs([{ source: 'demo/notes', content: doc('notes', '替换') }, { content: doc('plain') }]);
  assert.deepEqual(result.results.map(r => r.ok), [false, true]);
  assert.equal((await manager.findSkill('notes')).body.trim(), 'Example');
  assert.ok(await manager.findSkill('plain'));
});

test('会话首次切换继承包来源，独立选择、成员变化、回到跟随和 profile 隔离', async t => {
  const { cwd, home } = await fixture(t);
  const a = await save('A', ['lint', 'code-review']);
  const b = await save('B', ['test-api', 'code-review']);
  await toggle(cwd, a, true);
  await toggle(cwd, b, true, 's1');
  assert.deepEqual(await session('s1'), ['code-review', 'lint', 'test-api']);
  await toggle(cwd, a, false, 's1');
  assert.deepEqual(await session('s1'), ['code-review', 'test-api']);
  assert.deepEqual(await active(cwd), ['code-review', 'lint']);
  assert.equal((await manager.sessionSkillView('other', cwd)).session.explicit, false);
  await manager.setSessionSkills('s1', cwd, ['code-review', 'test-api', 'notes']);
  await save('B2', ['code-review', 'lint'], b);
  assert.deepEqual(await session('s1'), ['code-review', 'lint', 'notes']);
  await toggle(cwd, b, false, 's1');
  assert.deepEqual(await session('s1'), ['notes']);
  process.env.DSH_PROFILE_DIR = join(home, 'desktop');
  assert.equal((await manager.readSessionConfig('s1')).explicit, false);
  process.env.DSH_PROFILE_DIR = join(home, 'web');
  await manager.setSessionSkills('s1', cwd, [], false);
  assert.equal((await manager.sessionSkillView('s1', cwd)).packages[0].active, true);
  assert.equal((await manager.readSessionConfig('s1')).explicit, false);
});

test('删除包只清理它贡献的启用，移除库技能同步清理索引，重装不会自动复活', async t => {
  const { cwd } = await fixture(t);
  const a = await save('A', ['code-review', 'lint']);
  const b = await save('B', ['code-review']);
  await toggle(cwd, a, true);
  await toggle(cwd, b, true);
  await toggle(cwd, a, true, 's');
  assert.equal((await manager.deletePackage(a)).ok, true);
  assert.deepEqual(await active(cwd), ['code-review']);
  assert.deepEqual(await session('s'), ['code-review']);
  assert.ok(await manager.findSkill('lint'));
  assert.equal((await manager.deleteSkill('code-review')).ok, true);
  await manager.importSkillDocs([{ content: doc('code-review') }]);
  assert.deepEqual((await manager.sessionSkillView('s', cwd)).packages[0].members, []);
  assert.deepEqual(await active(cwd), []);
  assert.deepEqual(await session('s'), []);
});

test('禁止无效名称、重名、预设或不存在的成员、未知工作区，防止失败时部分写入', async t => {
  const { home, cwd } = await fixture(t);
  for (const name of ['', '  ', '../dev', 'bad\nname']) assert.equal((await manager.savePackage({ name, members: ['lint'] })).ok, false);
  const id = await save('Dev', ['lint', 'test-api']);
  for (const input of [{ name: ' dev ', members: [] }, { name: 'Other', members: ['invalid'] }, { id, name: 'A', members: ['../lint'] }]) {
    assert.equal((await manager.savePackage(input)).ok, false);
  }
  assert.equal((await manager.togglePackage({ cwd: home, id, enable: true })).ok, false);
  const target = join(cwd, '.dsh', 'skills', 'test-api');
  await mkdir(target, { recursive: true });
  await writeFile(join(target, 'SKILL.md'), doc('test-api', 'local changes'));
  assert.equal((await manager.togglePackage({ cwd, id, enable: true })).ok, false);
  assert.deepEqual(await active(cwd), ['test-api']);
  assert.match(await readFile(join(target, 'SKILL.md'), 'utf8'), /local changes/);
  assert.equal((await manager.sessionSkillView('', cwd)).packages[0].active, false);
});

test('多根 ZIP 建包复用同名技能，保留嵌套资源和来源，不改启用', async t => {
  const { cwd } = await fixture(t);
  const zip = new AdmZip();
  zip.addFile('demo-main/skills/code-review/SKILL.md', Buffer.from(doc('code-review', 'other content')));
  zip.addFile('demo-main/skills/design/SKILL.md', Buffer.from(doc('design')));
  zip.addFile('demo-main/skills/design/references/ref.txt', Buffer.from('ref'));
  const result = await manager.importPackageZip(zip.toBuffer(), '设计', 'team/demo');
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.reused, ['code-review']);
  assert.deepEqual(result.package.members.sort(), ['code-review', 'design']);
  assert.equal((await manager.findSkill('code-review')).body.trim(), 'Example');
  assert.equal(await readFile(join(manager.skillsRoot(), 'design', 'references', 'ref.txt'), 'utf8'), 'ref');
  assert.equal((await manager.sessionSkillView('', cwd)).sources.design, 'team/demo');
  assert.deepEqual(await active(cwd), []);
});

test('目录按来源记录，未记录的技能仍可见，筛选来源不产生启用状态', async t => {
  const { cwd } = await fixture(t);
  await manager.importSkillDocs([{ source: 'repo-main/skills/alpha', content: doc('alpha') }, { content: doc('beta') }]);
  const view = await manager.sessionSkillView('', cwd);
  assert.equal(view.sources.alpha, 'repo-main');
  assert.equal(view.sources.beta, undefined);
  assert.ok(view.skills.some(s => s.name === 'beta'));
  assert.deepEqual(await active(cwd), []);
});

test('工作区单独取消再勾选变为手动启用，目录重命名和移除也维护包来源', async t => {
  const { home, cwd } = await fixture(t);
  const id = await save('A', ['lint', 'code-review']);
  await toggle(cwd, id, true);
  await manager.unlinkGlobalSkillFromWorkspace(cwd, 'lint');
  await manager.linkGlobalSkillToWorkspace(cwd, 'lint');
  const moved = join(home, 'renamed');
  await rename(cwd, moved);
  assert.equal((await manager.renameWorkspace(cwd, moved)).ok, true);
  assert.equal((await manager.sessionSkillView('', moved)).packages[0].active, true);
  await toggle(moved, id, false);
  assert.deepEqual(await active(moved), ['lint']);
  await toggle(moved, id, true);
  await manager.forgetWorkspace(moved);
  await manager.registerWorkspace(moved);
  assert.equal((await manager.sessionSkillView('', moved)).packages[0].active, false);
  assert.deepEqual(await active(moved), ['code-review', 'lint']);
});

test('多工作区更新遇到冲突时回滚先前的变动，不让技能包半启用', async t => {
  const { home, cwd } = await fixture(t);
  const other = join(home, 'other');
  await mkdir(other);
  await manager.registerWorkspace(other);
  const id = await save('A', ['lint']);
  for (const path of [cwd, other]) await toggle(path, id, true);
  const conflict = join(other, '.dsh', 'skills', 'code-review');
  await mkdir(conflict);
  await writeFile(join(conflict, 'SKILL.md'), doc('code-review', 'independent'));
  const changed = await manager.savePackage({ id, name: 'A', members: ['test-api', 'code-review'] });
  assert.equal(changed.ok, false);
  assert.deepEqual(await active(cwd), ['lint']);
  assert.deepEqual(await active(other), ['code-review', 'lint']);
  assert.deepEqual((await manager.sessionSkillView('', cwd)).packages[0].members, ['lint']);
});

test('独立技能不可通过编辑器或工具改名占用已有包成员的标识', async t => {
  await fixture(t);
  await save('开发', ['code-review']);
  assert.equal((await manager.writeSkillFile('lint', 'SKILL.md', doc('code-review'))).ok, false);
  assert.equal((await manager.editSkill('notes', { frontmatter: { name: 'code-review' } })).ok, false);
  assert.deepEqual((await manager.scanDir(manager.skillsRoot())).map(e => e.name), ['code-review', 'lint', 'notes', 'test-api']);
});

test('包内成员可编辑正文，禁止把共享标识改成另一个名称', async t => {
  const { cwd } = await fixture(t);
  await save('共享', ['code-review']);
  assert.equal((await manager.writeSkillFile('code-review', 'SKILL.md', doc('code-review', 'updated'))).ok, true);
  assert.equal((await manager.writeSkillFile('code-review', 'SKILL.md', doc('other'))).ok, false);
  assert.equal((await manager.editSkill('code-review', { frontmatter: { name: 'other' } })).ok, false);
  assert.deepEqual((await manager.sessionSkillView('', cwd)).packages[0].members, ['code-review']);
  assert.equal((await manager.findSkill('code-review')).body.trim(), 'updated');
});

test('目录建包按最近的 SKILL.md 归档，标记仓库并跳过已有源文件，同名包拒绝写入', async t => {
  const { cwd } = await fixture(t);
  const file = (path, text) => ({ path, b64: Buffer.from(text).toString('base64') });
  const files = [file('a/SKILL.md', doc('web')), file('a/b/SKILL.md', doc('ios')),
    file('a/b/lib/help.txt', 'docs'), file('README.md', 'unrelated'), file('review/SKILL.md', doc('code-review', 'ignore'))];
  const result = await manager.importPackageDirectory({ name: '开发', files, repository: 'https://github.com/team/dev.git' });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.reused, ['code-review']);
  assert.deepEqual(await readdir(join(manager.skillsRoot(), 'web')), ['SKILL.md']);
  assert.equal(await readFile(join(manager.skillsRoot(), 'ios', 'lib', 'help.txt'), 'utf8'), 'docs');
  const { sources } = await manager.sessionSkillView('', cwd);
  assert.equal(sources.ios, 'team/dev');
  assert.equal(sources['code-review'], undefined);
  const extra = [file('SKILL.md', doc('new-skill'))];
  assert.equal((await manager.importPackageDirectory({ name: '开发', files: extra })).ok, false);
  assert.equal((await manager.importPackageDirectory({ name: '新包', files: [...extra, file('../bad', 'bad')] })).ok, false);
  assert.equal((await manager.importPackageDirectory({ name: '重复', files: [...extra, file('d/SKILL.md', doc('new-skill'))] })).ok, false);
  assert.equal(await manager.findSkill('new-skill'), undefined);
});
