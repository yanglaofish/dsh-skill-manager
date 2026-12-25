// 仅在隔离目录使用真实桌面依赖，不启动或改写用户的 profile。
const { createRequire, registerHooks } = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
const runtimeRequire = createRequire(path.join(process.argv[2], 'package.json'));
let resolving = false;
registerHooks({ resolve(specifier, context, next) {
  if (!resolving && specifier.startsWith('@deepseek-ai/')) {
    let resolved;
    try { resolving = true; resolved = runtimeRequire.resolve(specifier); }
    finally { resolving = false; }
    return { url: pathToFileURL(resolved).href, shortCircuit: true };
  }
  return next(specifier, context);
} });

(async () => {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'skm-panel-runtime-'));
  process.env.DSH_HOME = path.join(root, 'dsh');
  process.env.DSH_AGENTS_HOME = path.join(root, 'agents');
  const { Context } = runtimeRequire('@deepseek-ai/cordis');
  const { ConnectionAuthentication, HostConnectionService } = runtimeRequire('@deepseek-ai/dsh-client-connection');
  const manager = require('../lib/index.js');
  const ctx = new Context(), routes = [];
  ctx.provide('tools', { register() { return () => {}; } });
  ctx.provide('sessions', { list: () => [] });
  ctx.provide('webServer', {
    host: '192.168.51.116', protocol: 'http:',
    register(route) { routes.push(route); return () => routes.splice(routes.indexOf(route), 1); },
  });
  const auth = new ConnectionAuthentication(ctx);
  const connection = new HostConnectionService(ctx, ['dsh.example.com:3003', 'dsh.internal']);
  let identity = connection.browserPeer;
  auth.register({ authenticate: () => identity });
  const plugin = ctx.plugin({ name: 'panel-runtime-test', apply: manager.apply });
  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(routes.length, 1);
    async function request(headers, expected) {
      let status;
      const route = routes[0];
      assert.equal(route.auth, 'required');
      const req = { method: 'GET', url: '/skill-manager/api/list', headers };
      const admission = ctx.bail(ctx.webServer, 'webserver/authorize', {
        ...req, url: new URL(req.url, 'http://localhost'), transport: 'http',
      }, route.auth);
      if (admission.kind === 'deny') status = admission.status;
      else await route.handler(req, {
        writeHead(code) { status = code; }, end() {},
      }, admission.peer);
      assert.equal(status, expected, JSON.stringify(headers));
    }
    const remote = { host: 'dsh.example.com:3003', origin: 'https://dsh.example.com:3003' };
    await request(remote, 200);
    await request({ host: 'dsh.internal:1234', origin: 'https://dsh.internal:1234' }, 200);
    await request({ host: 'dsh.example.com:3004' }, 403);
    await request({ host: 'evil.example.com' }, 403);
    await request({ ...remote, 'sec-fetch-site': 'cross-site' }, 403);
    await request({ ...remote, origin: 'https://evil.example.com:3003' }, 403);
    await request({ ...remote, origin: 'https://dsh.example.com:3004' }, 403);
    await request({ host: 'localhost:3080', origin: 'http://localhost:3080' }, 200);
    await request({ host: '[::1]:3080', origin: 'http://[::1]:3080' }, 200);
    identity = connection.createPeer({ principal: { kind: 'guest' } });
    await request(remote, 403);
    await identity.dispose();
    await request(remote, 401);
    await request({ host: 'localhost:3080' }, 401);
    await request({ host: 'evil.example.com' }, 403);
    console.log('PASS：真实 connection；可信域名；无端口授权；精确端口；IPv6；跨域拦截；401/403 区分。');
  } finally {
    await plugin.dispose();
    await connection.browserPeer.dispose();
    await fs.rm(root, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
