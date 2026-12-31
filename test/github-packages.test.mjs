import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, mkdir, readFile, writeFile, rm, cp, readdir } from 'node:fs/promises';
import * as m from '../lib/index.js';
import AdmZip from 'adm-zip';

const doc = (name, text = 'test') => '---\nname: ' + name + '\ndescription: sample\n---\n' + text;
const url = 'https://github.com/sample/team.git';
const hash = data => createHash('sha1').update('blob ' + Buffer.byteLength(data) + '\0').update(data).digest('hex');

async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-github-test-'));
  const cwd = join(home, 'project');
  await mkdir(cwd);
  process.env.DSH_HOME = home;
  process.env.DSH_AGENTS_HOME = join(home, 'agents');
  const files = {
    'skills/one/SKILL.md': doc('alpha'),
    'skills/one/subskills/part/SKILL.md': doc('inner'),
    'skills/one/data/icon.svg': 'image',
    'skills/two/SKILL.md': doc('beta'),
    'test/fixtures/example/SKILL.md': doc('fixture'),
    'README.md': 'not part of a skill',
  };
  const s = { files, cwd, home, revision: 'a'.repeat(40), requests: [], extra: [] };
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const u = new URL(input);
    s.requests.push(u.href);
    assert.equal(options.redirect, 'error');
    if (u.hostname === 'api.github.com') {
      if (s.timeout) {
        s.timeout = false;
        throw new TypeError('fetch failed', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } });
      }
      const tree = Object.entries(files).map(([path, value]) => ({
        path, type: 'blob', mode: '100644', size: Buffer.byteLength(value), sha: hash(value),
      }));
      return Response.json({ sha: s.revision, truncated: !!s.truncated, tree: tree.concat(s.extra) });
    }
    if (u.hostname === 'codeload.github.com') {
      const zip = new AdmZip();
      for (const [name, text] of Object.entries(files)) zip.addFile('team-' + s.revision + '/' + name, Buffer.from(text));
      return new Response(zip.toBuffer());
    }
    assert.equal(u.hostname, 'raw.githubusercontent.com');
    assert.ok(u.pathname.includes('/' + s.revision + '/'));
    const key = decodeURIComponent(u.pathname.split('/').slice(4).join('/'));
    return new Response(s.corrupt === key ? 'truncated' : files[key], { status: key in files ? 200 : 404 });
  });
  t.after(async () => { await rm(home, { recursive: true, force: true }); });
  await m.registerWorkspace(cwd);
  return s;
}
async function preview(opts = { url }) {
  const r = await m.previewGithub(opts);
  assert.ok(r.ok, r.error);
  return r;
}
async function install(names, opts = { url, name: '开发' }) {
  const r = await m.applyGithub({ ...opts, revision: (await preview(opts)).revision, selected: names });
  assert.ok(r.ok, r.error);
  return r.package;
}
const read = name => readFile(join(m.skillsRoot(), name, 'SKILL.md'), 'utf8');

test('短暂超时后重试，确认预览时不重复请求目录，也不能替换仓库', async t => {
  const s = await fixture(t);
  s.timeout = true;
  const p = await preview();
  assert.ok(p.previewId);
  const apply = { url, name:'演示', revision:p.revision, previewId:p.previewId, selected:['beta'] };
  assert.equal((await m.applyGithub({...apply,url:'org/another'})).ok,false);
  assert.equal((await m.applyGithub(apply)).ok,true);
  assert.equal(s.requests.filter(u=>u.startsWith('https://api.github.com/')).length,2);
  assert.equal(await read('beta'),doc('beta'));
  assert.ok(!await m.findSkill('alpha'));
});

test('另一个窗口已更新同一成员时，旧预览不得把它退回较早的版本', async t => {
  const s = await fixture(t);
  const { id } = await install(['alpha']);
  const path = 'skills/one/SKILL.md';
  s.files[path] = doc('alpha', 'v2');
  s.revision = 'b'.repeat(40);
  const old = await preview({ id });
  s.files[path] = doc('alpha', 'v3');
  s.revision = 'c'.repeat(40);
  const latest = await install(['alpha'], { id });
  // The old preview still points at an immutable, downloadable GitHub commit.
  s.files[path] = doc('alpha', 'v2');
  s.revision = old.revision;
  const result = await m.applyGithub({ id, previewId: old.previewId, revision: old.revision, selected: ['alpha'] });
  assert.equal(result.ok, false);
  assert.match(result.error, /重新检查/);
  assert.equal(await read('alpha'), doc('alpha', 'v3'));
  assert.deepEqual((await m.sessionSkillView('', s.cwd)).packages[0].github, latest.github);
});

test('更新前删除的技能不会被旧预览恢复，未变的另一个成员仍可单独更新', async t => {
  const s = await fixture(t);
  const { id } = await install(['alpha', 'beta']);
  s.files['skills/one/SKILL.md'] = doc('alpha', 'v2');
  s.files['skills/two/SKILL.md'] = doc('beta', 'v2');
  s.revision = 'b'.repeat(40);
  const { previewId, revision } = await preview({ id });
  assert.equal((await m.deleteSkill('alpha')).ok, true);
  const apply = selected => m.applyGithub({ id, previewId, revision, selected });
  assert.equal((await apply(['alpha', 'beta'])).ok, false);
  assert.equal(await m.findSkill('alpha'), undefined);
  assert.equal(await read('beta'), doc('beta'));
  assert.equal((await apply(['beta'])).ok, true);
  assert.equal(await read('beta'), doc('beta', 'v2'));
});

test('GitHub 检查以技能声明的 name 识别同名冲突，目录改名前后不能重复入库', async t => {
  const s = await fixture(t);
  const p = await preview();
  await m.importSkillDocs([{ content: doc('original', 'local') }]);
  assert.equal((await m.editSkill('original', { frontmatter: { name: 'alpha' } })).ok, true);
  assert.equal((await preview()).items.find(i => i.name === 'alpha').status, 'conflict');
  const result = await m.applyGithub({ url, name: '远端', revision: p.revision, previewId: p.previewId, selected: ['alpha'] });
  assert.equal(result.ok, false);
  assert.deepEqual((await m.scanDir(m.skillsRoot())).map(x => x.name), ['alpha']);
  assert.match(await read('original'), /local/);
  assert.deepEqual((await m.sessionSkillView('', s.cwd)).packages, []);
});

test('仅允许 GitHub 公开仓库和仓库目录链接，不能让本地标签变成下载地址', async t => {
  const s = await fixture(t);
  const local = await m.savePackage({ name: '本地', members: [] });
  for (const input of [{ id: local.package.id, url }, ...['https://github.com.example.org/a/b','http://github.com/a/b',
    'https://github.com@host/a/b','https://github.com/a/../b','file:///local','https://github.com/a/b?token=x',
    'https://github.com/a/b/tree/main/../dir','https://github.com/a/b/tree/main/%2e%2e'].map(url => ({ url }))]) {
    assert.equal((await m.previewGithub(input)).ok, false);
  }
  assert.equal(s.requests.length, 0);
  assert.deepEqual((await preview({ url: 'https://github.com/sample/team/tree/main/skills/two' })).items.map(i => i.name), ['beta']);
  s.truncated = true;
  assert.equal((await m.previewGithub({ url })).ok, false);
});

test('按实际 name 导入，保留子技能和资源，仓库检查无写入，更新按成员选择', async t => {
  const s = await fixture(t);
  const p = await preview();
  assert.deepEqual(p.items.map(i => i.name), ['alpha','beta']);
  assert.ok(p.items.every(i => i.status === 'new'));
  assert.deepEqual((await m.sessionSkillView('',s.cwd)).packages, []);
  const pkg = await install(['alpha']);
  assert.equal(pkg.github.repo, 'sample/team');
  assert.deepEqual(pkg.members,['alpha']);
  assert.equal(await readFile(join(m.skillsRoot(),'alpha/subskills/part/SKILL.md'),'utf8'), doc('inner'));
  assert.equal(await readFile(join(m.skillsRoot(),'alpha/data/icon.svg'),'utf8'),'image');
  assert.ok(!await m.findSkill('beta'));
  assert.deepEqual(await m.listWorkspaceSkills(s.cwd), []);
  const id = pkg.id;
  await m.savePackage({ id, name: '新名称', members:['alpha'] });
  assert.equal((await preview({ id })).items[0].status, 'same');
  await m.togglePackage({ id, cwd:s.cwd, enable:true });
  s.files['skills/one/SKILL.md'] = doc('alpha','v2');
  s.revision = 'b'.repeat(40);
  const diff = await preview({ id });
  assert.deepEqual(diff.items.map(i=>i.status),['update','new']);
  assert.equal(await read('alpha'),doc('alpha'));
  assert.equal((await m.applyGithub({ id, revision:p.revision, selected:['alpha'] })).ok,false);
  await install(['alpha'],{ id });
  assert.equal(await read('alpha'),doc('alpha','v2'));
  assert.equal(await readFile(join(s.cwd,'.dsh/skills/alpha/SKILL.md'),'utf8'),doc('alpha','v2'));
  assert.ok(!await m.findSkill('beta'));
  await install(['beta'],{ id });
  assert.deepEqual((await m.listWorkspaceSkills(s.cwd)).map(x=>x.name).sort(),['alpha','beta']);
  delete s.files['skills/two/SKILL.md'];
  assert.equal((await preview({ id })).items.find(i=>i.name==='beta').status,'removed');
  assert.equal(await read('beta'),doc('beta'));
});

test('手工修改、同名冲突和下载错误均保留本地内容，校验通过后才写文件', async t => {
  const s = await fixture(t);
  await m.importSkillDocs([{content:doc('beta','我的文件')}]);
  assert.equal((await preview()).items.find(i=>i.name==='beta').status, 'conflict');
  s.corrupt = 'skills/one/data/icon.svg';
  assert.equal((await m.applyGithub({url,name:'测试',revision:s.revision,selected:['alpha']})).ok,false);
  assert.ok(!await m.findSkill('alpha'));
  s.corrupt = '';
  const {id} = await install(['alpha']);
  s.files['skills/one/data/icon.svg']='changed';
  assert.equal((await preview({id})).items[0].status,'update');
  await writeFile(join(m.skillsRoot(),'alpha/data/icon.svg'),'本地编辑');
  assert.equal((await preview({id})).items[0].status,'local');
  for(const selected of [['alpha'],['beta'],['not-in-list'],[]]){
    assert.equal((await m.applyGithub({id,revision:s.revision,selected})).ok,false);
  }
  assert.equal(await read('beta'),doc('beta','我的文件'));
  assert.equal(await readFile(join(m.skillsRoot(),'alpha/data/icon.svg'),'utf8'),'本地编辑');
});

test('根目录技能、批量下载及嵌套文件，跳过不安全的链接', async t => {
  const s = await fixture(t);
  for(const k of Object.keys(s.files))delete s.files[k];
  s.files['SKILL.md']=doc('root-tool');
  for(let i=0;i<16;i++)s.files['data/f'+i]=String(i);
  s.extra.push({ type:'blob',mode:'120000',path:'secret',sha:'e'.repeat(40),size:4 });
  assert.equal((await m.previewGithub({url})).ok,false);
  s.extra=[];
  await install(['root-tool']);
  assert.equal((await readdir(join(m.skillsRoot(),'root-tool/data'))).length,16);
  assert.ok(s.requests.some(u=>u.startsWith('https://codeload.github.com/')));
});

test('含本地子链接的技能单独标记冲突，其他成员仍能检查、更新和免下载复用', async t => {
  const s = await fixture(t);
  const { id } = await install(['alpha', 'beta']);
  const { symlink } = await import('node:fs/promises');
  await symlink(s.cwd, join(m.skillsRoot(), 'alpha/extra'), process.platform === 'win32' ? 'junction' : 'dir');
  s.files['skills/two/SKILL.md'] = doc('beta', 'v2');
  const p = await preview({ id });
  assert.deepEqual(p.items.map(i => i.status), ['local', 'update']);
  assert.ok((await m.applyGithub({ id, previewId: p.previewId, revision: p.revision, selected: ['beta'] })).ok);
  assert.equal(await read('beta'), doc('beta', 'v2'));
  const other = await preview();
  assert.equal(other.items.find(i => i.name === 'beta').status, 'reuse');
  const before = s.requests.length;
  const result = await m.applyGithub({ url, name: '复用', previewId: other.previewId, revision: other.revision, selected: ['beta'] });
  assert.equal(result.ok, true, result.error);
  assert.equal(s.requests.length, before);
});

test('GitHub 更新不覆盖从未启用该包的登记项目中的同内容独立目录', async t => {
  const s = await fixture(t);
  const { id } = await install(['alpha']);
  const target = join(s.cwd, '.dsh/skills/alpha');
  await cp(join(m.skillsRoot(), 'alpha'), target, { recursive: true });
  s.files['skills/one/SKILL.md'] = doc('alpha', 'v2');
  await install(['alpha'], { id });
  assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), doc('alpha'));
  assert.equal(await read('alpha'), doc('alpha', 'v2'));
});

test('GitHub 单独更新所选成员时，未选的项目副本有改动也能保留', async t => {
  const s = await fixture(t);
  const { id } = await install(['alpha', 'beta']);
  const dir = join(s.cwd, '.dsh/skills');
  await cp(join(m.skillsRoot(), 'alpha'), join(dir, 'alpha'), { recursive: true });
  assert.ok((await m.togglePackage({ id, cwd: s.cwd, enable: true })).ok);
  const a = join(dir, 'alpha/SKILL.md');
  await writeFile(a, doc('alpha', 'local'));
  s.files['skills/two/SKILL.md'] = doc('beta', 'v2');
  const { revision, previewId } = await preview({ id });
  const result = await m.applyGithub({ id, revision, previewId, selected: ['beta'] });
  assert.equal(result.ok, true, result.error);
  assert.equal(await readFile(a, 'utf8'), doc('alpha', 'local'));
  assert.equal(await readFile(join(dir, 'beta/SKILL.md'), 'utf8'), doc('beta', 'v2'));
  assert.equal(await read('beta'), doc('beta', 'v2'));
});

test('已启用包的工作区副本同步，发生冲突时整批回滚并保留独立版本', async t => {
  const s = await fixture(t);
  const { id } = await install(['alpha']);
  const dir = join(s.cwd, '.dsh/skills');
  await mkdir(dir, { recursive: true });
  await cp(join(m.skillsRoot(), 'alpha'), join(dir, 'alpha'), { recursive: true });
  assert.ok((await m.togglePackage({ id, cwd: s.cwd, enable: true })).ok);
  s.files['skills/one/SKILL.md'] = doc('alpha', 'v2');
  await install(['alpha'], {id});
  const copy = join(dir,'alpha/SKILL.md');
  assert.equal(await readFile(copy,'utf8'),doc('alpha','v2'));
  await mkdir(join(dir,'beta'));
  await writeFile(join(dir,'beta/SKILL.md'),doc('beta','本地独立版本'));
  s.files['skills/one/SKILL.md'] = doc('alpha','v3');
  const bad = await m.applyGithub({id,revision:s.revision,selected:['alpha','beta']});
  assert.equal(bad.ok,false);
  assert.equal(await read('alpha'),doc('alpha','v2'));
  assert.equal(await readFile(copy,'utf8'),doc('alpha','v2'));
  assert.equal(await readFile(join(dir,'beta/SKILL.md'),'utf8'),doc('beta','本地独立版本'));
  assert.ok(!await m.findSkill('beta'));
  assert.deepEqual((await preview({id})).items.map(i=>i.status),['update','new']);
});

test('选择单个分支、单个文件和嵌套目录，拒绝重复定义及超限响应', async t => {
  const s = await fixture(t);
  const base = 'https://github.com/sample/team/';
  assert.equal((await preview({url:base+'tree/main'})).items.length,2);
  assert.equal((await preview({url:base+'blob/main/skills/one/SKILL.md'})).items[0].name,'alpha');
  assert.equal((await preview({url:base+'tree/main/skills/one/subskills/part'})).items[0].name,'inner');
  s.files['skills/dup/SKILL.md']=doc('alpha');
  assert.equal((await m.previewGithub({url})).ok,false);
  delete s.files['skills/dup/SKILL.md'];
  s.extra=[{path:'skills/one/huge',mode:'100644',type:'blob',sha:'a'.repeat(40),size:161*1024*1024}];
  const tooBig=await m.applyGithub({url,name:'开发',revision:s.revision,selected:['alpha']});
  assert.equal(tooBig.ok,false);
  assert.match(tooBig.error,/160 MB/);
  assert.ok(!await m.findSkill('alpha'));
});
