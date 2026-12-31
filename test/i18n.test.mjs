import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const placeholders = value => [...value.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

function install() {
  let plugin, active = 'zh';
  const entries = new Map(), catalog = new Map(), cleanup = [];
  const locale = {
    register(ns, dict) {
      assert.ok(!catalog.has(ns));
      catalog.set(ns, dict);
      return () => catalog.delete(ns);
    },
    getSnapshot: () => ({ active }),
    bind: ns => key => catalog.get(ns)?.[active]?.[key] ?? catalog.get(ns)?.en[key] ?? key,
  };
  vm.runInNewContext(read('lib/client.js'), { window: { __ModuleLoader__: {
    load(bundle) { plugin = bundle.factory(() => ({ Component: class {} })); },
  } } });
  plugin.apply({
    locale,
    effect(start) { cleanup.push(start()); },
    slots: {
      inject(name, register) { cleanup.push(register()); },
      register({ name, label }) { entries.set(name, label); return () => entries.delete(name); },
    },
  });
  return { catalog, change: lang => { active = lang; },
    label(name) { const value = entries.get(name); return typeof value === 'function' ? value() : value; },
    dispose() { for (const close of cleanup.reverse()) close?.(); } };
}

test('existing settings, conversation and library labels follow the active host locale', () => {
  const host = install();
  const labels = () => ['settings.section','conversation.view','sidebar.panellist'].map(host.label);
  assert.deepEqual(labels(), ['技能管理','技能','技能库']);
  host.change('en');
  assert.deepEqual(labels(), ['Skill Manager','Skills','Skill Library']);
  host.change('fr');
  assert.deepEqual(labels(), ['Skill Manager','Skills','Skill Library']);
  host.change('zh');
  assert.deepEqual(labels(), ['技能管理','技能','技能库']);
  host.dispose();
});

test('registered Chinese and English translations have matching placeholders and dispose on unload', () => {
  const host = install();
  assert.equal(host.catalog.size, 1);
  const [{ en, zh }] = host.catalog.values();
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  assert.ok(Object.keys(en).length);
  for (const [key, value] of Object.entries(en)) {
    assert.ok(value?.trim() && zh[key]?.trim(), key);
    assert.doesNotMatch(value, /\p{Script=Han}/u, key);
    assert.deepEqual(placeholders(value), placeholders(zh[key]), key);
  }
  host.dispose();
  assert.equal(host.catalog.size, 0);
});

test('DSH can resolve plugin titles and descriptions from both exported locale files', () => {
  const pkg = JSON.parse(read('package.json'));
  for (const lang of ['zh', 'en']) {
    const target = pkg.exports['./locale/*.json'];
    assert.ok(target, 'export the locale files for DSH');
    const { meta } = JSON.parse(read(target.replace('*', lang)));
    assert.ok(meta.title && meta.description);
    assert.equal(/\p{Script=Han}/u.test(meta.title + meta.description), lang === 'zh');
    assert.ok(pkg.files.includes(meta.detail));
    assert.match(read(meta.detail), lang === 'zh' ? /## 选择适合你的 DSH 版本/ : /## Choose your DSH version/);
  }
});
