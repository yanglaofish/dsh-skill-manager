import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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
