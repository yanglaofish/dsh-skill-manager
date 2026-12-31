import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { apply, savePackage, sessionSkillView } from '../lib/index.js';
import { messages } from '../lib/panel-messages.js';

// Exercise the registered handler. Each case has its own library and profile.
async function panel(t, services = {}) {
  const home = await mkdtemp(join(tmpdir(), 'skm-i18n-'));
  const env = { DSH_HOME: home, DSH_AGENTS_HOME: join(home, 'agents'), DSH_PROFILE: '', DSH_PROFILE_DIR: '' };
  const previous = Object.keys(env).map(k => [k, process.env[k]]);
  Object.assign(process.env, env);
  const dispose = [], tools = new Map();
  let handler, ready;
  t.after(async () => {
    for (const close of dispose.reverse()) await close?.();
    for (const [k, v] of previous) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await rm(home, { force: true, recursive: true });
  });
  services.webServer = { register(route) { handler = route.handler; } };
  apply({
    tools: { register(tool) { tools.set(tool.name, tool); } },
    sessions: { list: () => [] }, on() {}, provide() {}, get: key => services[key],
    effect(setup, label) {
      const close = setup();
      if (label === 'skill-manager: pending migration') ready = close();
      else dispose.push(close);
    },
  });
  await ready;
  async function request(path, data, status = 200, kind = 'owner') {
    const req = Readable.from(data === undefined ? [] : [Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data))]);
    req.url = '/skill-manager/api' + path;
    req.method = data === undefined ? 'GET' : 'POST';
    let code, body;
    await handler(req, { writeHead(value) { code = value; }, end(value) { body = value; } },
      { principal: { kind }, signal: new AbortController().signal });
    assert.equal(code, status, body);
    return kind === 'owner' ? JSON.parse(body) : body;
  }
  return { request, tools, home };
}

function checkError(result, original, zh, en) {
  assert.equal(result.error, original);
  assert.match(result.errorI18n?.zh, zh);
  assert.match(result.errorI18n?.en, en);
}

test('both languages expose the same parameters as the original error', () => {
  const parameters = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  assert.ok(Object.keys(messages).length);
  for (const [key, { zh, en, legacy = zh }] of Object.entries(messages)) {
    assert.match(zh, /\p{Script=Han}/u, key);
    assert.ok(en?.trim(), key);
    assert.doesNotMatch(en, /\p{Script=Han}/u, key);
    assert.deepEqual(parameters(zh), parameters(legacy), key);
    assert.deepEqual(parameters(en), parameters(legacy), key);
  }
});

test('panel validation keeps original errors and HTTP status, including workspace paths', async t => {
  const { request, home } = await panel(t);
  assert.equal(await request('/list', undefined, 403, 'guest'), 'forbidden');
  checkError(await request('/session/set', {}, 400), 'sessionId 非法', /会话/, /session/i);
  checkError(await request('/skill-file', {}, 400), 'content must be a string', /字符串/, /string/i);
  const cwd = join(home, '项目-{name}-$&');
  for (const path of ['/workspace/toggle', '/workspace/package']) {
    const result = await request(path, { cwd, enable: true }, path.endsWith('toggle') ? 403 : 200);
    checkError(result, 'workspace not registered: ' + cwd, /工作区/, /workspace/i);
    for (const text of Object.values(result.errorI18n)) assert.ok(text.includes(cwd));
  }
});

test('package failures are bilingual only in the panel, including caught exceptions', async t => {
  const { request } = await panel(t);
  const original = '请输入 1 到 64 个字符的包名，不能包含路径分隔符或控制字符';
  assert.deepEqual(await savePackage({ name: '/' }), { ok: false, error: original });
  checkError(await request('/packages/save', { name: '/' }), original, /包名/, /package name/i);
  checkError(await request('/packages/github/preview', { url: 'x'.repeat(65536) }, 500),
    '请求体过大（上限 0.0625 MB）', /0\.0625 MB/, /0\.0625 MB/);
});

test('GitHub errors retain the status and foreign diagnostics stay verbatim even if the text matches', async t => {
  const { request } = await panel(t);
  const route = '/packages/github/preview';
  let external = false;
  t.mock.method(globalThis, 'fetch', async () => {
    if (external) throw new Error('已存在同名技能包');
    return new Response(null, { status: 422 });
  });
  checkError(await request(route, { url: 'owner/repo' }), 'GitHub 下载失败 · HTTP 422', /下载失败.*422/, /download.*422/i);
  external = true;
  assert.deepEqual(await request(route, { url: 'owner/repo' }), { ok: false, error: '已存在同名技能包' });
});

test('standalone ZIP errors include context and package ZIP errors keep their own message', async t => {
  const { request } = await panel(t);
  const zip = Buffer.alloc(0);
  checkError(await request('/import', zip), '导入失败，原版本未覆盖：空文件（zip 包为空）', /导入失败.*空文件/, /import failed.*empty/i);
  checkError(await request('/packages/import', zip), '空文件（zip 包为空）', /空文件/, /empty/i);
});

test('batch errors include localized causes without modifying sources or skill data', async t => {
  const { request } = await panel(t);
  const source = '用户-{name}-$&.md';
  const frontmatter = { name: 'original', description: '技能包不存在，请刷新',
    error: '已存在同名技能包', results: [{ error: 'sessionId 非法' }], session: { error: 'not found' } };
  const content = '---\n' + JSON.stringify(frontmatter) + '\n---\n正文 {name}';
  const { results } = await request('/import/batch', { items: [{ source }, { source, content }] });
  checkError(results[0], '导入失败，原版本未覆盖：SKILL.md 为空', /导入失败.*为空/, /import failed.*empty/i);
  assert.equal(results[0].source, source);
  assert.ok(results[1].ok && !('errorI18n' in results[1]));
  assert.deepEqual((await request('/get?name=original')).skill.frontmatter, frontmatter);
  assert.equal((await request('/skill-file?name=original&path=SKILL.md')).content, content);
});

test('editing errors translate path checks and package restrictions without renaming a skill', async t => {
  const { request } = await panel(t);
  const content = '---\nname: original\ndescription: 中文\n---\n正文';
  await request('/import/batch', { items: [{ content }] });
  const saved = await request('/packages/save', { name: '已存在同名技能包', members: ['original'] });
  assert.equal(saved.package.name, '已存在同名技能包');
  const path = '../坏-{path}-$&';
  const failed = await request('/skill-file', { name: 'original', path, content });
  checkError(failed, 'cannot write ' + path + ': 非法技能文件路径', /无法写入.*非法/, /write.*invalid/i);
  for (const text of Object.values(failed.errorI18n)) assert.ok(text.includes(path));
  const rename = await request('/skill-file', { name: 'original', path: 'SKILL.md', content: content.replace('original', 'renamed') });
  checkError(rename, '该技能属于技能包。请先从包中移除，再更改 name。', /技能包/, /package/i);
  assert.equal((await request('/skill-file?name=original&path=SKILL.md')).content, content);
});

test('a missing skill carries translations only for the panel, leaving tool results unchanged', async t => {
  const { request, tools } = await panel(t);
  const missing = await request('/get?name=missing', undefined, 404);
  checkError(missing, 'skill missing not found', /技能.*missing/, /skill missing/i);
  assert.deepEqual(await tools.get('skill_manager_delete').execute({ name: 'missing' }), { ok: false, error: missing.error });
});

test('session read errors are bilingual in the view without rewriting session state', async t => {
  const { request, home } = await panel(t);
  const dir = join(home, 'skill-manager', 'sessions');
  const file = join(dir, 'test.json');
  await mkdir(dir, { recursive: true });
  await writeFile(file, '{"enabled":false}');
  const { session } = await request('/view?sessionId=test');
  checkError(session, '会话选择文件无法读取：会话选择字段类型损坏', /会话.*字段/, /session.*field/i);
  assert.equal((await sessionSkillView('test', '')).session.errorI18n, undefined);
  assert.equal(await readFile(file, 'utf8'), '{"enabled":false}');
});

test('only unnamed built-in presets get localized fallback labels in the panel', async t => {
  const { request, tools } = await panel(t, {
    agentPresets: { list: () => [{ id: 'standard' }, { id: 'chat' }, { id: 'cordis' }, { id: 'ptc', name: 'PTC 模式' }], acquireScope: id => ({ key: id }) },
    skills: { list: ({ scope }) => scope ? [{ name: 'sample-' + scope }] : [] },
  });
  for (const path of ['/list', '/view', '/search?q=sample']) {
    const result = await request(path);
    const items = result.skills ?? result.results;
    const builtin = items.find(s => s.name === 'sample-standard').preset;
    assert.equal(builtin.label, '标准模式');
    assert.equal(builtin.labelI18n?.zh, '标准模式');
    assert.match(builtin.labelI18n.en, /standard/i);
    const chat = items.find(s => s.name === 'sample-chat').preset;
    assert.equal(chat.label, 'chat');
    assert.deepEqual(chat.labelI18n, {zh:'聊天模式', en:'Chat mode'});
    assert.equal(items.find(s => s.name === 'sample-cordis').preset.labelI18n.en, 'Creator mode');
    const named = items.find(s => s.name === 'sample-ptc').preset;
    assert.equal(named.label, 'PTC 模式');
    assert.equal(named.labelI18n, undefined);
  }
  const { skills } = await tools.get('skill_manager_list').execute({});
  assert.ok(skills.every(s => !('labelI18n' in s.preset)));
});
