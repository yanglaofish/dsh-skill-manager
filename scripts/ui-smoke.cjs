// 本地 UI 验收：真实 React 与插件组件，API 全部使用内存样本，不读写用户技能。
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assets = path.resolve(__dirname, '../../logs/skill-manager-ui');
const source = fs.readFileSync(path.resolve(__dirname, '../lib/client.js'), 'utf8');
const hostTheme = fs.readFileSync(process.env.SKM_HOST_THEME || path.join(assets, 'host-theme.css'), 'utf8');
let skills = [
  ['code-review', '审查代码变更，检查实现是否符合规范与需求，定位回归风险。'],
  ['design-taste-frontend-and-components', '优化现有界面的布局、层级与交互，保持产品的视觉一致性。'.repeat(10)],
  ['diagnosing-bugs', '通过可复现的证据定位问题，从根因修复错误与性能回退。'],
  ['research', '调查技术问题，核对一手来源，将结论整理成可复用的资料。'],
  ['skill-creator', '编写和维护技能说明，组织脚本、参考资料与其他支持文件。'],
  ['documents', '创建、编辑和校验文档，保留结构、样式及版面细节。'],
  ['preset-example', '由当前智能体预设提供的技能，保留只读状态。'],
].map(([name, description]) => ({ name, description, origin: name.startsWith('preset') ? 'preset' : 'user', layer: 'global', enabled: true }));
const enabled = new Set();
let holdToggle = false, releaseToggle;
let importedBatch;
let editedCwd;
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
${hostTheme}
html,body,#root{height:100%;margin:0}body{font-family:Segoe UI,Microsoft YaHei,sans-serif;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}.compact{max-width:620px;margin:auto;padding:24px;box-sizing:border-box}.pair{display:grid;grid-template-columns:1fr 1fr;height:100%;gap:24px}.pair>div{overflow:auto;min-width:0;padding:20px}
</style><div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script><script>
window.__ModuleLoader__={load(bundle){window.plugin=bundle.factory(name=>name==='react'?React:name==='react/jsx-runtime'?{}:{});}};
</script><script src="/client.js"></script><script>
const params=new URLSearchParams(location.search);document.body.toggleAttribute('data-ds-dark-theme', params.has('dark'));
const h=React.createElement, Panel=plugin.SkillManagerPanel;
const root=ReactDOM.createRoot(document.getElementById('root'));
if(params.has('pair'))root.render(h('div',{className:'pair'},h('div',{id:'wide'},h(Panel,{presentation:'panel'})),h('div',{id:'compact'},h(Panel,{presentation:'settings'}))));
else if(params.has('compact'))root.render(h('div',{className:'compact'},h(Panel,{presentation:'settings'})));
else root.render(h(Panel,{presentation:'panel'}));
</script></html>`;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (data, type = 'application/json') => { res.setHeader('Content-Type', type + '; charset=utf-8'); res.end(type === 'application/json' ? JSON.stringify(data) : data); };
  if (url.pathname === '/') return send(html, 'text/html');
  if (url.pathname === '/client.js') return send(source, 'application/javascript');
  if (['/react.js', '/react-dom.js'].includes(url.pathname)) return send(fs.readFileSync(path.join(assets, url.pathname.slice(1))), 'application/javascript');
  let body = ''; for await (const chunk of req) body += chunk;
  const data = body ? JSON.parse(body) : {};
  const endpoint = url.pathname.replace('/skill-manager/api', '');
  if (endpoint === '/import/batch') {
    importedBatch = data.items;
    skills.push({ name: 'ui-import-example', description: '导入验收样本', origin: 'user', layer: 'global', enabled: true });
    return send({ ok: true, results: [{ ok: true, source: 'ui-import-example', name: 'ui-import-example', restored: 1 }] });
  }
  if (endpoint === '/delete') { skills = skills.filter((s) => s.name !== data.name); return send({ ok: true }); }
  if (endpoint === '/workspace/toggle') {
    if (data.enable) enabled.add(data.name); else enabled.delete(data.name);
    if (holdToggle) await new Promise((resolve) => { releaseToggle = resolve; });
    return send({ ok: true });
  }
  if (endpoint === '/list') return send({ ok: true, skills, stats: { total: skills.length, preset: 1, workspaceCount: 1 } });
  if (endpoint === '/view') return send({
    ok: true, version: '2.0.1', skills: skills.map((s) => ({ ...s, layer: enabled.has(s.name) ? 'workspace' : s.layer })),
    workspaces: [
      { cwd: 'E:/Projects/skills-demo', exists: true, enabledCount: enabled.size, enabled: [...enabled] },
      { cwd: 'E:/Projects/other', exists: true, enabledCount: 1, enabled: ['diagnosing-bugs'] },
    ], session: { cwd: 'E:/Projects/skills-demo', explicit: false },
  });
  if (endpoint === '/unmanaged') return send({ ok: true, items: [] });
  if (endpoint === '/search' && url.searchParams.get('q') === 'project-only') {
    return send({ ok: true, results: [{ name: 'project-only', description: '独立副本',
      origin: 'user', layer: 'workspace', workspace: 'E:/Projects/other' }] });
  }
  if (endpoint === '/search') return send({ ok: true, results: skills.filter((s) => (s.name + s.description).includes(url.searchParams.get('q')) ) });
  if (endpoint === '/get') return send({ ok: true, skill: skills.find((s) => s.name === url.searchParams.get('name')) ?? { name: url.searchParams.get('name') } });
  if (endpoint === '/skill-files') {
    editedCwd = url.searchParams.get('cwd');
    return send({ ok: true, files: [{ name: 'SKILL.md', path: 'SKILL.md', type: 'file' }] });
  }
  if (endpoint === '/skill-file') return send({ ok: true, content: '# 示例技能\n\n技能说明与参考资料。' });
  send({ ok: true });
});
(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    const url = `http://127.0.0.1:${server.address().port}`;
    const assertImportContrast = async (label) => {
      const colors = await page.locator('.dskm_primary').evaluate((el) => {
        const s = getComputedStyle(el);
        return { foreground: s.color, background: s.backgroundColor, disabled: el.querySelector('input').disabled };
      });
      assert.equal(colors.disabled, false, label + ' 导入按钮不应禁用');
      assert.ok(!colors.background.includes('rgba') || !colors.background.endsWith(', 0)'), label + ' 导入按钮背景不能透明：' + JSON.stringify(colors));
      const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).map((v) => {
        const channel = Number(v) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const a = luminance(colors.foreground), b = luminance(colors.background);
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, label + ' 导入文字对比度不足：' + JSON.stringify(colors));
    };
    const checkGrid = async (manager, columns) => {
      const grid = manager.locator('.dskm_grid').first();
      const layout = await grid.evaluate(el => {
        const overflow = node => node.scrollWidth > node.clientWidth + 1;
        const cards = [...el.querySelectorAll('.dskm_card')];
        const visible = [...el.querySelectorAll('button')].every(btn => {
          const rect = btn.getBoundingClientRect(), parent = btn.closest('.dskm_card').getBoundingClientRect();
          return rect.left >= parent.left && rect.right <= parent.right && rect.bottom <= parent.bottom;
        });
        return {
          columns: getComputedStyle(el).gridTemplateColumns.split(' ').length,
          overflow: overflow(el) || cards.some(overflow),
          clippedActions: !visible,
          extraLines: [...el.querySelectorAll('.dskm_carddesc')].some(node =>
            node.clientHeight > parseFloat(getComputedStyle(node).lineHeight) * 2 + 1),
        };
      });
      assert.deepEqual(layout, { columns, overflow: false, clippedActions: false, extraLines: false });
    };
    const themeColors = {};
    for (const [name, suffix, width] of [['wide-light', '', 1180], ['compact-light', '?compact', 650], ['compact-dark', '?compact&dark', 650], ['settings-560', '?compact', 608], ['settings-480', '?compact', 528], ['narrow', '?compact', 390]]) {
      await page.setViewportSize({ width, height: 900 }); await page.goto(url + suffix);
      await page.getByText('code-review', { exact: true }).waitFor();
      const chooserPromise = page.waitForEvent('filechooser');
      await page.locator('.dskm_headeractions label').filter({ hasText: '导入技能' }).click();
      const chooser = await chooserPromise;
      assert.equal(await chooser.element().getAttribute('webkitdirectory'), '');
      await page.evaluate(() => document.activeElement?.blur());
      themeColors[name] = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      await page.screenshot({ path: path.join(assets, name + '.png'), fullPage: true });
      await assertImportContrast(name);
      await page.locator('.dskm_primary').hover();
      await assertImportContrast(name + ' 悬停');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, name + ' 不应横向溢出');
      const manager = page.locator('.dskm_manager');
      const overflowChild = await manager.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      assert.equal(overflowChild, false, name + ' 容器不应横向溢出');
      for (const [mode, count] of [['双栏', 2], ['四栏', 4]]) {
        await manager.getByRole('button', { name: mode, exact: true }).click();
        await checkGrid(manager, count);
        const card = manager.locator('.dskm_card').filter({ hasText: 'code-review' });
        assert.equal(await manager.getByRole('button', { name: /^(查看|查看\/编辑)$/ }).count(), 0, '卡片不再单列查看按钮');
        const detail = manager.getByRole('dialog', { name: 'code-review', exact: true });
        // Hit the description and the padding, independently of the title.
        if (count === 2) await card.locator('.dskm_carddesc').click();
        else await card.click({ position: { x: 3, y: 3 } });
        await detail.getByRole('button', { name: '编辑', exact: true }).waitFor({ timeout: 3000 });
        await page.keyboard.press('Escape');
        await detail.waitFor({ state: 'detached' });
        assert.equal(await card.getAttribute('aria-pressed'), null, '打开详情不应切换启用状态');
      }
      if (width === 390) {
        await manager.getByText('code-review', { exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: '编辑', exact: true }).click();
        const area = dialog.locator('textarea');
        assert.ok((await area.boundingBox()).width > 300);
        for (const label of ['保存', '取消', '关闭']) {
          const btn = dialog.getByRole('button', { name: label, exact: true });
          assert.ok(await btn.evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
          }), label + ' 必须可见且可点击');
        }
        await area.fill('编辑后保留的草稿');
        await page.keyboard.press('Escape');
        await dialog.getByRole('button', { name: '继续编辑' }).click();
        assert.equal(await area.inputValue(), '编辑后保留的草稿');
        await page.keyboard.press('Escape');
        await dialog.getByRole('button', { name: '放弃更改' }).click();
        await dialog.waitFor({ state: 'detached' });
      }
    }
    assert.notEqual(themeColors['compact-light'], themeColors['compact-dark'], '必须实际切换宿主深色主题');
    const fixture = path.join(assets, 'ui-import-example');
    fs.mkdirSync(path.join(fixture, 'references'), { recursive: true });
    fs.writeFileSync(path.join(fixture, 'SKILL.md'), '---\nname: ui-import-example\ndescription: 导入验收样本\n---\n# 测试技能\n');
    fs.writeFileSync(path.join(fixture, 'references', 'guide.md'), '# 附属资料\n');
    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('.dskm_headeractions label').filter({ hasText: '导入技能' }).click();
    await (await chooserPromise).setFiles(fixture);
    await page.getByText('导入完成：成功 1 / 1', { exact: false }).waitFor();
    assert.deepEqual(importedBatch[0].files.map((file) => file.path).sort(), ['SKILL.md', 'references/guide.md']);
    assert.equal(Buffer.from(importedBatch[0].files.find((file) => file.path === 'references/guide.md').b64, 'base64').toString(), '# 附属资料\n');
    await page.getByText('ui-import-example', { exact: true }).waitFor();
    await page.setViewportSize({ width: 1400, height: 900 }); await page.goto(url + '?pair');
    await page.locator('#wide').getByText('code-review', { exact: true }).waitFor();
    await page.locator('#compact').getByText('code-review', { exact: true }).waitFor();
    const wide = page.locator('#wide');
    const preset = wide.locator('.dskm_card').filter({ hasText: 'preset-example' });
    await preset.click();
    assert.equal(await preset.getByRole('button').count(), 0);
    assert.equal(await page.getByRole('dialog').count(), 0, '预设不应误开同名用户技能');
    const review = wide.locator('.dskm_card').filter({ hasText: 'code-review' });
    const open = review.getByRole('button', { name: '打开 code-review', exact: true });
    for (const key of ['Enter', 'Space']) {
      await open.press(key);
      const detail = wide.getByRole('dialog', { name: 'code-review', exact: true });
      await detail.waitFor();
      await page.keyboard.press('Escape');
      await detail.waitFor({ state: 'detached' });
    }
    const remove = review.getByRole('button', { name: '删除', exact: true });
    for (const key of ['Enter', 'Space']) {
      const confirmation = page.waitForEvent('dialog', { timeout: 3000 });
      page.once('dialog', dialog => dialog.dismiss());
      await remove.press(key);
      assert.equal((await confirmation).type(), 'confirm');
      assert.equal(await page.getByRole('dialog').count(), 0, '取消删除不应打开详情');
      assert.equal(await review.count(), 1);
    }
    await page.locator('#wide').getByRole('searchbox').fill('project-only');
    const found = page.locator('#wide .dskm_card').filter({ hasText: 'project-only' });
    await found.locator('.dskm_cardtag').click();
    await page.locator('#wide .dskm_ftedit').waitFor();
    assert.equal(editedCwd, 'E:/Projects/other', '工作区命中必须编辑来源工作区的副本');
    await page.locator('#wide').getByRole('button', { name: '关闭' }).click();
    assert.equal(await found.getByRole('button', { name: '删除', exact: true }).count(), 0, '不能对工作区命中调用技能库删除');
    await page.locator('#wide').getByRole('searchbox').fill('');
    page.on('dialog', (dialog) => dialog.accept());
    await page.locator('#wide .dskm_card').filter({ hasText: 'code-review' }).getByRole('button', { name: '删除', exact: true }).click();
    await page.locator('#compact').getByText('code-review', { exact: true }).waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('dialog').count(), 0, '确认删除不应打开详情');
    await page.locator('#compact').getByRole('searchbox').fill('research');
    await page.locator('#compact').getByText('research', { exact: true }).waitFor();
    await page.locator('#wide .dskm_card').filter({ hasText: 'research' }).getByRole('button', { name: '删除', exact: true }).click();
    await page.locator('#compact').getByText('没有找到匹配', { exact: false }).waitFor();
    for (const id of ['wide', 'compact']) await page.locator('#' + id).getByRole('button', { name: '工作区配置', exact: true }).click();
    const skillRow = page.locator('#wide .dskm_card').filter({ hasText: 'documents' });
    const originalRow = await skillRow.elementHandle();
    await skillRow.click();
    await page.locator('#compact .dskm_card_on').filter({ hasText: 'documents' }).waitFor();
    await page.locator('#wide .dskm_card_on').filter({ hasText: 'documents' }).waitFor();
    assert.equal(await originalRow.evaluate((row) => row.isConnected), true, '勾选刷新时应保留原列表行');
    assert.equal(await originalRow.getAttribute('aria-pressed'), 'true');
    await originalRow.dispose();
    const compactPanel = page.locator('#compact');
    await compactPanel.getByRole('button', { name: '全部技能', exact: true }).click();
    await compactPanel.getByRole('searchbox').fill('');
    const filter = compactPanel.getByRole('button', { name: '筛选技能', exact: true });
    const menu = compactPanel.getByRole('dialog', { name: '技能筛选' });
    const status = async label => {
      await filter.click();
      await menu.getByRole('checkbox', { name: label, exact: true }).check();
      const count = label === '全部' ? '0' : '1';
      await menu.getByText('已选 ' + count + ' 项', { exact: true }).waitFor();
      assert.equal(await filter.locator('.dskm_filtercount').textContent(), count);
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
    };
    await status('仅看启用');
    await compactPanel.getByText('documents', { exact: true }).waitFor();
    assert.equal(await compactPanel.locator('.dskm_card').count(), 1);
    const workspace = compactPanel.getByRole('combobox', { name: '工作区', exact: true });
    await workspace.selectOption('E:/Projects/other');
    await compactPanel.getByText('diagnosing-bugs', { exact: true }).waitFor();
    await compactPanel.getByRole('searchbox').fill('documents');
    await compactPanel.getByText('没有符合筛选条件的技能。', { exact: true }).waitFor();
    await workspace.selectOption('E:/Projects/skills-demo');
    await compactPanel.getByText('documents', { exact: true }).waitFor();
    await compactPanel.getByRole('searchbox').fill('');
    await status('仅看未启用');
    assert.equal(await compactPanel.getByText('documents', { exact: true }).count(), 0);
    await status('全部');
    await compactPanel.getByRole('button', { name: '工作区配置', exact: true }).click();
    // 另一面板发起的保存延迟完成，模拟编辑期间收到后台变更通知。
    holdToggle = true;
    await page.locator('#compact .dskm_card_on').filter({ hasText: 'documents' }).click();
    await page.locator('#wide').getByRole('button', { name: '全部技能', exact: true }).click();
    await page.locator('#wide .dskm_card').filter({ hasText: 'documents' }).click();
    await page.locator('#wide').getByRole('button', { name: '编辑', exact: true }).click();
    assert.equal(editedCwd, null, '技能库编辑器不得切换到工作区的同名副本');
    await page.locator('#wide textarea').fill('# 未保存草稿');
    assert.equal(typeof releaseToggle, 'function');
    releaseToggle();
    await page.locator('#compact .dskm_card_off').filter({ hasText: 'documents' }).waitFor();
    assert.equal(await page.locator('#wide textarea').inputValue(), '# 未保存草稿');
    assert.deepEqual(errors, []);
    console.log('UI 验收通过。整卡打开、键盘操作、双栏、四栏、窄屏编辑及草稿保护、主题、导入、删除、搜索和面板同步均正常。');
  } finally { await browser.close(); server.close(); }
})().catch((error) => { console.error(error); server.close(); process.exitCode = 1; });
