// Exercise the real client and authenticated handler with disposable skills.
// Reuses the React/theme fixtures of ui-smoke.cjs, without a listening server.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const AdmZip = require('adm-zip');
const assets = path.resolve(__dirname, '../../logs/skill-manager-ui');
const output = process.env.SKM_PACKAGE_OUTPUT || assets;

(async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-package-ui-'));
  process.env.DSH_HOME = home;
  process.env.DSH_AGENTS_HOME = path.join(home, 'agents');
  const cwd = path.join(home, 'workspace');
  await fs.mkdir(cwd);
  let handler, browser;
  const disposers = [];
  try {
    const manager = require('../lib/index.js');
    const session = { id: 'demo', header: { cwd } };
    const webServer = { register: r => { handler = r.handler; return () => {}; } };
    manager.apply({
      get: name => name === 'webServer' ? webServer : undefined,
      sessions: { list: () => [session], get: () => session },
      tools: { register: () => () => {} }, on() {}, provide() {}, inject() {},
      effect(fn) { disposers.push(fn()); }, logger: { info() {}, warn() {} },
    });
    await manager.registerWorkspace(cwd);
    await manager.importSkillDocs([
      ['code-review', '检查代码变更与回归风险', 'team/shared'],
      ['design-system', '统一组件规范，检查明暗主题、窄屏布局、键盘焦点和多语言界面的可访问性', 'team/web'],
      ['api-contract', '对照接口规范检查请求和响应', 'team/backend'],
      ['release-notes', '整理本次版本更新记录', 'team/shared'],
    ].map(([name, description, repository]) => ({ repository, content: '---\nname: ' + name + '\ndescription: ' + description + '\n---\n正文' })));
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true, ignoreDefaultArgs: ['--hide-scrollbars'] });
    const page = await browser.newPage({ viewport: { width: 1080, height: 780 }, locale: 'zh-CN' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(4500);
    await page.route('http://localhost/**', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="UTF-8"><div id="root"></div>' });
      if (!url.pathname.startsWith('/skill-manager/api/')) return route.abort();
      const data = request.postDataBuffer();
      let status, body;
      await handler({
        url: url.pathname + url.search, method: request.method(), headers: request.headers(),
        async *[Symbol.asyncIterator]() { if (data) yield data; },
      }, { writeHead: code => { status = code; }, end: value => { body = value; } },
      { principal: { kind: 'owner' }, signal: new AbortController().signal });
      await route.fulfill({ status, contentType: 'application/json', body });
    });
    await page.goto('http://localhost/');
    await page.addStyleTag({ path: process.env.SKM_HOST_THEME || path.join(assets, 'host-theme.css') });
    await page.addStyleTag({ content: 'body{margin:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:Segoe UI,Microsoft YaHei,sans-serif}#root{max-width:1040px;margin:auto;padding:20px;box-sizing:border-box}' });
    for (const file of ['react.js', 'react-dom.js']) await page.addScriptTag({ path: path.join(assets, file) });
    await page.evaluate(() => {
      window.__ModuleLoader__ = { load: bundle => { window.plugin = bundle.factory(name => name === 'react' ? React : {}); } };
      window.root = ReactDOM.createRoot(document.getElementById('root'));
    });
    await page.addScriptTag({ path: path.resolve(__dirname, '../lib/client.js') });
    await page.evaluate(() => root.render(React.createElement(plugin.SkillManagerPanel, { initialSessionId: 'demo' })));
    const button = name => page.getByRole('button', { name, exact: true });
    // Exercise the rendered theme, including inherited text colors and hover.
    const compareLayouts = async (scope, states) => {
      const paint = async el => el.evaluate(async node => {
        const style = getComputedStyle(node);
        void style.backgroundColor;
        await Promise.all(node.getAnimations().map(a => a.finished.catch(() => {})));
        const color = selector => getComputedStyle(node.querySelector(selector)).color;
        const dot = node.querySelector('.dskm_dot');
        return {
          pressed: node.getAttribute('aria-pressed'), bg: style.backgroundColor,
          border: node.hasAttribute('aria-pressed') ? style.borderTopColor : null,
          opacity: style.opacity, filter: style.filter,
          title: color('.dskm_name, .dskm_cardname'), desc: color('.dskm_desc, .dskm_carddesc'),
          dot: dot && dot.getClientRects().length ? getComputedStyle(dot).backgroundColor : null,
        };
      });
      for (const dark of [false, true]) {
        await page.evaluate(d => document.body.toggleAttribute('data-ds-dark-theme', d), dark);
        let expected;
        for (const layout of ['双栏', '四栏']) {
          await button(layout).click();
          const actual = {};
          for (const [name, pressed] of Object.entries(states)) {
            const item = page.locator('.dskm_card').filter({ has: page.getByText(name, { exact: true }) });
            await page.mouse.move(0, 0);
            const normal = await paint(item);
            assert.equal(normal.pressed, pressed);
            await item.hover();
            actual[name] = { normal, hover: await paint(item) };
          }
          if (expected) assert.deepEqual(actual, expected, scope + ' ' + layout + (dark ? ' 深色' : ' 浅色'));
          else expected = actual;
        }
      }
      await page.evaluate(() => document.body.removeAttribute('data-ds-dark-theme'));
      await button('双栏').click();
    };
    const shot = async name => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
      });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
      await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
    };
    await page.getByText('code-review', { exact: true }).waitFor();
    // The original import must keep independent skills outside every package.
    const single = path.join(home, 'local-notes');
    await fs.mkdir(single);
    await fs.writeFile(path.join(single, 'SKILL.md'), '---\nname: local-notes\ndescription: 整理本地笔记\n---\n正文');
    await page.getByLabel('导入技能文件夹', { exact: true }).setInputFiles(single);
    await page.getByText('local-notes', { exact: true }).waitFor();
    assert.equal((await manager.sessionSkillView('', cwd)).packages.length, 0);
    const filter = button('筛选技能');
    const menu = page.getByRole('dialog', { name: '技能筛选' });
    const choose = async name => {
      if (!await menu.isVisible()) await filter.click();
      await menu.getByRole('checkbox', { name, exact: true }).check();
    };
    const close = async () => { if (await menu.isVisible()) await page.keyboard.press('Escape'); };
    const status = async name => { await choose(name); await close(); };
    const checkCount = async count => {
      await menu.getByText('已选 ' + count + ' 项', { exact: true }).waitFor();
      assert.equal(await filter.locator('.dskm_filtercount').textContent(), String(count));
    };
    assert.equal(await button('单栏').count(), 0);
    assert.equal(await button('双栏').getAttribute('aria-pressed'), 'true');
    await filter.click();
    assert.equal(await menu.getByText('来源', { exact:true }).count(), 0);
    await checkCount(0);
    await close();
    await button('技能包').click();
    for (const [name, extra] of [['前端开发', 'design-system'], ['后端开发', 'api-contract']]) {
      await button('新建技能包').click();
      await page.getByLabel('技能包名称').fill(name);
      for (const skill of ['code-review', extra]) await page.getByRole('checkbox', { name: skill, exact: true }).check();
      await button('保存技能包').click();
      await button('打开 ' + name).waitFor();
    }
    await shot('packages');
    const extraPackages = ['UI', 'QA 回归测试', '文档与发布', '跨平台无障碍与多语言界面适配检查 · Accessibility & Localization'];
    for (const name of extraPackages) {
      await button('新建技能包').click();
      await page.getByLabel('技能包名称').fill(name);
      await button('保存技能包').click();
      await button('打开 ' + name).waitFor();
    }
    for (const width of [604, 390, 320]) {
      await page.setViewportSize({ width, height: 640 });
      const nav = page.locator('.dskm_pkgnav');
      assert.equal(await nav.locator('button').count(), 6);
      assert.ok(await nav.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
        '窄屏技能包导航应能同时看到六个包');
      const edit = await button('编辑技能包').boundingBox();
      const remove = await button('删除技能包').boundingBox();
      assert.equal(edit.y, remove.y, '长包名不能把删除按钮挤到下一行');
      const toolbar = page.locator('.dskm_pkgpanel > .dskm_pkgbar .dskm_btn');
      assert.equal(await toolbar.count(), 4);
      assert.ok(await toolbar.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth + 1)));
    }
    for (const name of extraPackages.reverse()) {
      await button('打开 ' + name).click();
      page.once('dialog', dialog => dialog.accept());
      await button('删除技能包').click();
      await button('打开 ' + name).waitFor({ state: 'detached' });
    }
    await page.setViewportSize({ width: 1080, height: 780 });
    await button('打开 后端开发').click();
    await button('新建技能包').click();
    await choose('未分包');
    await close();
    await button('全选当前').click();
    await page.getByText('已选 2 个技能', { exact: true }).waitFor();
    assert.equal(await page.getByRole('checkbox', { name: 'local-notes', exact: true }).isChecked(), true);
    assert.equal(await page.getByRole('checkbox', { name: 'code-review', exact: true }).count(), 0);
    await button('取消').click();
    await button('编辑技能包').click();
    assert.equal(await page.getByRole('checkbox', { name: 'code-review', exact: true }).isChecked(), true);
    await page.setViewportSize({ width: 390, height: 820 });
    await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''));
    await shot('packages-narrow');
    await button('取消').click();
    await page.evaluate(() => document.body.removeAttribute('data-ds-dark-theme'));
    await page.setViewportSize({ width: 960, height: 770 });
    const bundle = path.join(home, 'sample-kit');
    const text = name => '---\nname: ' + name + '\ndescription: sample\n---\nsample';
    await fs.mkdir(path.join(bundle, 'skills', 'debug'), { recursive: true });
    await fs.writeFile(path.join(bundle, 'skills', 'debug', 'SKILL.md'), text('debug'));
    await fs.writeFile(path.join(bundle, 'other.txt'), 'unrelated');
    await page.getByLabel('导入技能包文件夹').setInputFiles(bundle);

    await button('导入并建包').click();
    await button('打开 sample-kit').waitFor();
    await page.getByText('自建', { exact:true }).waitFor();
    const zip = new AdmZip();
    for (const skill of ['debug', 'audit']) zip.addFile('repo/' + skill + '/SKILL.md', Buffer.from(text(skill)));
    await page.getByLabel('导入技能包 ZIP').setInputFiles({ name: 'tools.zip', mimeType: 'application/zip', buffer: zip.toBuffer() });
    await button('导入并建包').click();
    await button('打开 tools').waitFor();
    await page.getByText(/复用库中已有的 debug/).waitFor();
    await button('编辑技能包').click();
    await page.getByLabel('技能包名称').fill('工具箱');
    await page.getByRole('checkbox', { name: 'debug', exact: true }).uncheck();
    await button('保存技能包').click();
    await button('打开 工具箱').waitFor();
    page.once('dialog', dialog => dialog.accept());
    await button('删除技能包').click();
    await button('打开 工具箱').waitFor({ state: 'detached' });
    assert.ok(await manager.findSkill('audit'));
    assert.deepEqual(await manager.listWorkspaceSkills(cwd), []);
    await button('工作区配置').click();
    const pack = (name, active) => page.locator('.dskm_packswitch[aria-checked="' + active + '"][aria-label="' + name + '整包开关"]');
    assert.equal(await button('双栏').getAttribute('aria-pressed'), 'true');
    await button('按包').click();
    const toggle = async (name, enabled) => { await pack(name, !enabled).click(); await pack(name, enabled).waitFor(); };
    await toggle('前端开发', true);
    await toggle('后端开发', true);
    await shot('workspace-packages');
    await toggle('前端开发', false);
    assert.deepEqual((await manager.listWorkspaceSkills(cwd)).map(s => s.name), ['api-contract', 'code-review']);
    await pack('前端开发',false).waitFor();
    await page.locator('.dskm_packcard').filter({hasText:'前端开发'}).getByText('1 / 2',{exact:true}).waitFor();
    await button('查看 前端开发').click();
    assert.equal(await page.locator('.dskm_card').count(),2);
    await button('全部包').click();
    await button('双栏').click();
    await compareLayouts('工作区', { 'code-review': 'true', 'design-system': 'false' });
    await page.setViewportSize({ width:390, height:740 });
    await button('四栏').click();
    const shared = page.locator('.dskm_card').filter({ hasText: 'code-review' });
    assert.ok(await shared.locator('.dskm_tag').evaluate(tag => {
      const count = tag.querySelector('.dskm_membercount');
      return count?.textContent === '+1' && count.offsetWidth > 0 &&
        count.getBoundingClientRect().right <= tag.getBoundingClientRect().right;
    }), '窄卡片保留共享数量');
    await button('双栏').click();
    await page.setViewportSize({ width: 1080, height: 780 });
    const names = async expected => assert.deepEqual((await page.locator('.dskm_card .dskm_cardname').allTextContents()).sort(), expected);
    const firstRow = page.locator('.dskm_card').first();
    const y = (await firstRow.boundingBox()).y;
    await filter.click();
    await menu.waitFor();
    assert.equal((await firstRow.boundingBox()).y, y, '打开浮层不应移动列表');
    await choose('前端开发');
    await names(['code-review', 'design-system']);
    await choose('后端开发');
    await names(['api-contract', 'code-review', 'design-system']);
    await page.keyboard.press('Escape');
    assert.equal(await filter.getAttribute('aria-expanded'), 'false');
    await status('仅看启用');
    await names(['api-contract', 'code-review']);
    await status('仅看未启用');
    await names(['design-system']);
    await status('全部');
    await filter.click();
    await page.setViewportSize({ width: 390, height: 820 });
    await checkCount(2);
    const bounds = await menu.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390);
    await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''));
    await shot('workspace-filters-narrow');
    await page.evaluate(() => document.body.removeAttribute('data-ds-dark-theme'));
    await page.setViewportSize({ width: 960, height: 770 });
    await shot('workspace-filters');
    await close();
    assert.deepEqual((await manager.listWorkspaceSkills(cwd)).map(s => s.name), ['api-contract', 'code-review']);
    await button('全部技能').click();
    assert.equal(await page.getByText('code-review', { exact: true }).count(), 1);
    await compareLayouts('技能库', { 'code-review': null });
    await page.setViewportSize({width:720,height:450});
    await filter.click();
    await choose('未分包');
    const list = menu.locator('.dskm_filterscroll');
    assert.equal(await list.evaluate(el => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto'), true);
    await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert.ok(await list.evaluate(el => el.scrollTop > 0));
    await names(['audit', 'local-notes', 'release-notes']);
    await button('重置').click();
    await choose('前端开发');
    await choose('后端开发');
    await filter.click();
    await status('仅看启用');
    await names(['api-contract', 'code-review']);
    await filter.click();
    await checkCount(3);
    await shot('library-menu');
    await close();
    await names(['api-contract','code-review']);
    await page.getByRole('searchbox').fill('design');
    await page.getByText('没有符合筛选条件的技能。', { exact: true }).waitFor();
    // Exercise both authenticated endpoints. Only the outbound GitHub data is a fixture.
    const nativeFetch = globalThis.fetch;
    let version = 1;
    globalThis.fetch = async (input, init) => {
      const u = new URL(input);
      const data = Buffer.from('---\nname: from-github\ndescription: github example\n---\nv' + version);
      if (u.hostname === 'api.github.com') return Response.json({sha: String(version).repeat(40),tree:[
        {path:'skills/first/SKILL.md',mode:'100644',type:'blob',size:data.length,
         sha:require('node:crypto').createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex')},
      ]});
      if (u.hostname === 'raw.githubusercontent.com') return new Response(data);
      return nativeFetch(input, init);
    };
    try {
      await button('技能包').click();
      await button('从 GitHub 导入').click();
      await page.getByLabel('GitHub 仓库链接').fill('https://github.com/org/sample');
      await button('扫描仓库').click();
      await page.getByRole('checkbox',{name:'from-github',exact:true}).check();
      await button('导入所选').click();
      await button('打开 sample').waitFor();
      await page.getByText('org/sample',{exact:true}).waitFor();
      await page.setViewportSize({width:390,height:740});
      await shot('github-package');
      version=2;
      await button('检查更新').click();
      await page.getByText('可更新',{exact:true}).waitFor();
      await shot('github-preview');
      const readVersion=()=>fs.readFile(path.join(manager.skillsRoot(),'from-github/SKILL.md'),'utf8');
      assert.match(await readVersion(),/v1$/);
      assert.ok(await button('更新所选').isDisabled());
      await page.getByRole('checkbox',{name:'from-github',exact:true}).check();
      await button('更新所选').click();
      await button('检查更新').waitFor();
      assert.match(await readVersion(),/v2$/);
      await button('检查更新').click();
      await page.getByText('已同步',{exact:true}).waitFor();
      await button('取消').click();
      await button('打开 前端开发').click();
      assert.equal(await button('检查更新').count(),0);
      await page.getByText('自建',{exact:true}).waitFor();
      await page.setViewportSize({width:960,height:770});
    } finally { globalThis.fetch=nativeFetch; }
    await page.evaluate(() => root.render(React.createElement(plugin.WorkspaceSkillsPanel, { initialSessionId: 'demo', embed: true })));
    await button('按包').click();
    await toggle('前端开发', true);
    await toggle('后端开发', false);
    assert.deepEqual((await manager.readSessionConfig('demo')).enabled.sort(), ['code-review', 'design-system']);
    await button('双栏').click();
    await compareLayouts('会话', { 'code-review': 'true', 'api-contract': 'false' });
    await filter.click();
    await choose('后端开发');
    await filter.click();
    await status('仅看启用');
    await names(['code-review']);
    await status('仅看未启用');
    await names(['api-contract']);
    await page.getByRole('button', { name: /回到跟随/ }).click();
    await page.locator('.dskm_empty').waitFor();
    await names([]);
    await button('按包').click();
    await pack('后端开发',true).waitFor();
    assert.equal((await manager.readSessionConfig('demo')).explicit, false);
    assert.deepEqual(errors, []);
    console.log('PASS 独立导入、交叉筛选、跨包共享、工作区与会话切换、回到跟随、按包浏览、双栏和四栏配色、GitHub 导入和更新');
  } finally {
    await browser?.close();
    for (const fn of disposers) if (typeof fn === 'function') await fn();
    await fs.rm(home, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
