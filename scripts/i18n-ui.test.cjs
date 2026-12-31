// Uses a stock DSH locale bundle and React 18. See README-en.md for setup.
const path = require('node:path');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const runtime = path.resolve(process.env.DSH_UI_RUNTIME || path.join(__dirname, '../.test-runtime'));
const ui = createRequire(path.join(runtime, 'package.json'));
const { chromium } = ui('playwright');
const localeFile = process.env.DSH_LOCALE_MODULE || ui.resolve('@deepseek-ai/dsh-client-locale/client');
const client = process.env.SKM_CLIENT || path.resolve(__dirname, '../lib/client.js');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 884, height: 740 }, locale: 'zh-CN' });
    const errors = [], calls = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(4000);
    const skills = [{ name: 'html-check', description: '用户自填 · {name}', origin: 'user', layer: 'global' }];
    const packages = [{ id: 'one', name: '中文包 · {name}', members: ['html-check'], active: false, enabledCount: 0 }];
    const body = {
      '/list': { skills, packages, stats: { total: 1 } },
      '/view': { skills, packages, version: '4.5.0', session: { cwd: '/work', explicit: false },
        workspaces: [{ cwd: '/work', exists: true, enabled: [], enabledCount: 0 }] },
      '/unmanaged': { items: [] },
      '/skill-files': { files: [{ name: 'SKILL.md', path: 'SKILL.md', type: 'file' }] },
      '/skill-file': { content: '# 示例正文' },
      '/packages/github/preview': { ok: false, error: '示例错误', errorI18n: { zh: '示例错误', en: 'Example error' } },
    };
    await page.route('http://localhost/**', route => {
      const endpoint = new URL(route.request().url()).pathname.replace('/skill-manager/api', '');
      if (endpoint === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><div id="root"></div>' });
      calls.push(endpoint);
      return route.fulfill({ json: { ok: true, ...body[endpoint] } });
    });
    await page.goto('http://localhost/');
    if (process.env.SKM_HOST_THEME) await page.addStyleTag({ path: process.env.SKM_HOST_THEME });
    await page.addStyleTag({ content: 'body{margin:0;font-family:Segoe UI,Microsoft YaHei,sans-serif;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}#root{padding:14px}' });
    for (const pkg of ['react','react-dom']) {
      await page.addScriptTag({ path: path.join(path.dirname(ui.resolve(pkg + '/package.json')), 'umd', pkg + '.production.min.js') });
    }
    await page.evaluate(() => {
      window.modules = {};
      window.__ModuleLoader__ = { load(bundle) {
        modules[bundle.id] = bundle.factory(id => id === 'react' ? React : {});
      } };
    });
    await page.addScriptTag({ path: localeFile });
    await page.addScriptTag({ path: client });
    await page.evaluate(() => {
      const { LocaleRuntime } = modules['@deepseek-ai/dsh-client-locale'];
      const plugin = modules['@yanglaofish/dsh-skill-manager'];
      const views = {}, disposers = [];
      const locale = new LocaleRuntime({ emit() {} }, undefined, { languages: ['zh-CN'], preference: 'zh' });
      locale.addLanguage({ id: 'fr', label: 'Français', fallback: 'en' });
      window.change = id => locale.setLocale(id);
      plugin.apply({ locale, effect(start) { disposers.push(start()); },
        slots: { inject: (_, fn) => disposers.push(fn()), register({name}, view) { views[name] = view; return () => {}; } } });
      const root = ReactDOM.createRoot(document.getElementById('root'));
      window.openPanel = name => root.render(React.createElement(views[name], { useSession: f => f({sessionId:'demo'}) }));
      window.cleanup = () => { root.unmount(); for (const f of disposers.reverse()) f?.(); };
      openPanel('main');
    });
    const text = name => page.getByText(name, { exact: true }).first();
    const button = name => page.getByRole('button', { name, exact: true }).first();
    const set = lang => page.evaluate(id => change(id), lang);
    const noOverflow = async () => {
      for (const width of [320, 390, 610, 1024]) {
        await page.setViewportSize({ width, height: 680 });
        const overflow = await page.evaluate(() => {
          const nodes = document.querySelectorAll('html,.dskm_btn,.dskm_tabs,.dskm_tab,.dskm_manager,.dskm_pkgbar,.dskm_ws,.dskm_packcard,.dskm_search,.dskm_viewbar,.dskm_ghstate');
          return Array.from(nodes).filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
            .map(n => n.className + ' +' + (n.scrollWidth - n.clientWidth));
        });
        assert.deepEqual(overflow, [], 'Overflow at ' + width + 'px ' + overflow.join(', '));
      }
    };
    await text('html-check').waitFor();
    await button('四栏').click();
    await button('筛选技能').click();
    await text('中文包 · {name}').last().waitFor();
    const previous = calls.length;
    await set('en');
    await button('Filter skills').waitFor();
    await text('Ungrouped').waitFor();
    assert.ok(await button('Filter skills').getAttribute('aria-expanded') === 'true');
    await page.keyboard.press('Escape');
    await noOverflow();
    // Match the width of the settings panel in the desktop host.
    await page.setViewportSize({ width: 648, height: 780 });
    const gap = await page.locator('.dskm_search').first().evaluate(bar => {
      const center = el => { const { y, height } = el.getBoundingClientRect(); return y + height / 2; };
      return Math.abs(center(bar.querySelector('.dskm_input')) - center(bar.querySelector('.dskm_viewbar')));
    });
    assert.ok(gap < 2, 'desktop search controls split across rows (' + gap + ' px)');
    assert.equal(calls.length, previous, 'changing language should not reload data');
    await button('Open html-check').click();
    await button('Edit').click();
    const editor = page.locator('textarea');
    await editor.fill('未保存 · {count} · en');
    await set('zh');
    await button('保存').waitFor();
    assert.equal(await editor.inputValue(), '未保存 · {count} · en');
    await set('fr');
    await button('Save').waitFor();
    await noOverflow();
    await button('Close').click();
    await button('Discard changes').click();
    await button('Skill Packages').click();
    await text('中文包 · {name}').waitFor();
    await text('1 package · 1 unique skill').waitFor();
    await text('用户自填 · {name}').waitFor();
    await noOverflow();
    await button('Import from GitHub').click();
    const url = page.getByPlaceholder('https://github.com/obra/superpowers');
    await url.fill('example/skills');
    await button('Scan repository').click();
    await text('Example error').waitFor();
    const before = calls.length;
    await set('zh');
    await text('示例错误').waitFor();
    assert.equal(await url.inputValue(), 'example/skills');
    assert.equal(calls.length, before);
    await page.evaluate(() => openPanel('conversation.view'));
    await text('html-check').waitFor();
    await set('en');
    await button('By package').click();
    await text('中文包 · {name}').waitFor();
    await noOverflow();
    await page.evaluate(() => cleanup());
    assert.deepEqual(errors, []);
    console.log('PASS live language switching, filter, preserved draft and input, server error, fallback, package and session layouts.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
