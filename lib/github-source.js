// Public GitHub imports. User URLs are parsed into data, never fetched directly.
// No git checkout, credential forwarding, shell commands or script execution.
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import AdmZip from 'adm-zip';
const MB = 1024 * 1024;
export const GITHUB_LIMIT = 160 * MB;
const oid = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
const slug = s => !!s && /^[a-zA-Z0-9_.-]{1,100}$/.test(s) && !s.includes('..') && s !== '.';
const encodePath = s => s.split('/').map(encodeURIComponent).join('/');

export function githubSource(input) {
  const text = typeof input === 'string' ? input.trim() : '';
  const m = /^(?:https:\/\/github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\/(tree|blob)\/([^/]+)(?:\/(.+?))?)?\/?$/i.exec(text);
  const project = m?.[2].replace(/\.git$/i, '');
  if (!m || !slug(m[1]) || !slug(project) || (m[4] && !slug(m[4])) || /[?#\\\x00-\x1f]/.test(text)) {
    throw new Error('请填写公开 GitHub 仓库链接或 owner/repo，目录链接需包含分支名和路径');
  }
  let path = decodeURIComponent(m[5] || '');
  if (m[3]?.toLowerCase() === 'blob' && !/(^|\/)SKILL\.md$/.test(path)) throw new Error('文件链接必须指向 SKILL.md');
  path = path.replace(/(^|\/)SKILL\.md$/, '');
  if (path && (path.length > 512 || /[\\\x00-\x1f]/.test(path) || path.split('/').some(x => !x || x === '.' || x === '..'))) {
    throw new Error('GitHub 目录路径无效');
  }
  return { repo: m[1] + '/' + project, ref: m[4] || 'HEAD', path };
}

export function storedSource(value) {
  const { repo, ref, path } = value;
  const checked = githubSource(repo + '/tree/' + ref + (path ? '/' + encodePath(path) : ''));
  if (repo !== checked.repo || !slug(ref) || checked.path !== path) throw new Error('仓库来源无效');
  return { repo, ref, path };
}

async function request(url, limit, ms = 25000) {
  const transient = ['UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'];
  for (let attempt = 0; ; attempt++) {
    try { return await requestOnce(url, limit, ms); }
    catch (e) {
      const code = e.cause?.code || e.code;
      if (attempt < 2 && (transient.includes(code) || e.retryable)) {
        await delay(350 * (attempt + 1));
        continue;
      }
      if (e.name === 'TimeoutError' || code || e.message === 'fetch failed') {
        throw new Error('访问 ' + new URL(url).hostname + ' 失败，请检查网络或代理 · ' + (code || e.message));
      }
      throw e;
    }
  }
}

async function requestOnce(url, limit, ms) {
  const response = await fetch(url, {
    redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(ms),
    headers: { 'user-agent': 'dsh-skill-manager' },
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404) throw new Error('GitHub 路径不存在或仓库非公开');
    if (response.status === 403 || response.status === 429) throw new Error('GitHub 拒绝访问或请求已达限额，请稍后重试');
    throw Object.assign(new Error('GitHub 下载失败 · HTTP ' + response.status), { retryable: response.status >= 500 });
  }
  const chunks = [];
  let size = 0;
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel(); throw new Error('GitHub 文件超过大小限制');
  }
  if (response.body) for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('GitHub 文件超过大小限制');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

// Match the blob identifiers provided by GitHub, including binary resources.
function blob(data) {
  return createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex');
}
function verify(file, bytes) {
  if (file.size !== bytes.length || blob(bytes) !== file.sha) throw new Error('GitHub 文件校验失败 · ' + file.path);
  return bytes;
}
function stamp(files) {
  const pairs = files.map(f => [f.rel, f.sha]).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  return createHash('sha256').update(JSON.stringify(pairs)).digest('hex');
}

async function parallel(items, task) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(6, items.length) }, async () => {
    while (next < items.length) await task(items[next++]);
  }));
}
async function raw(repo, revision, file) {
  const url = 'https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + encodePath(file.path);
  return verify(file, await request(url, file.size));
}

// A nested SKILL.md can be a helper referenced by a parent (Taste).
// It must remain in that parent's directory, including its resources.
export async function inspectRepository(source, parse, safePath) {
  const { repo, ref, path } = source;
  const tree = JSON.parse((await request('https://api.github.com/repos/' + repo + '/git/trees/' +
    encodeURIComponent(ref) + '?recursive=1', 12 * MB)).toString('utf8'));
  const revision = tree.sha;
  if (tree.truncated || !oid(revision) || !Array.isArray(tree.tree)) throw new Error('GitHub 返回的目录不完整，已停止导入');
  const entries = tree.tree.filter(e => e.type !== 'tree' && (!path || e.path.startsWith(path + '/')));
  const excluded = /(^|\/)(?:\.git|node_modules|tests?|__tests__|fixtures)(?:\/|$)/i;
  const roots = entries.filter(e => /(^|\/)SKILL\.md$/.test(e.path) && !excluded.test(e.path.slice(path.length)))
    .sort((a,b) => a.path.length - b.path.length);
  const groups = [];
  for (const md of roots) {
    if (groups.some(g => md.path.startsWith(g.prefix))) continue;
    if (md.size > MB || groups.length >= 100) throw new Error('请缩小导入范围，最多 100 个技能，每份 SKILL.md 不超过 1 MB');
    groups.push({ prefix: md.path.slice(0, -8), md, files: [], bytes: 0, seen: new Set() });
  }
  if (!groups.length) throw new Error('该目录中没有找到 SKILL.md');
  for (const file of entries) {
    const group = groups.find(g => file.path.startsWith(g.prefix));
    if (!group) continue;
    const rel = file.path.slice(group.prefix.length);
    if (file.type !== 'blob' || !['100644','100755'].includes(file.mode) || !oid(file.sha) ||
        !Number.isSafeInteger(file.size) || file.size < 0 || !safePath(file.path) || rel.includes('\\') ||
        group.seen.has(rel.toLowerCase()) || /(^|\/)\.git(\/|$)/i.test(rel)) {
      throw new Error('技能目录包含链接、重复文件或不支持的路径 · ' + file.path);
    }
    group.seen.add(rel.toLowerCase());
    group.files.push({ ...file, rel });
    group.bytes += file.size;
  }
  await parallel(groups, async g => {
    const text = (await raw(repo, revision, g.md)).toString('utf8');
    const { frontmatter, body } = parse(text);
    const name = frontmatter.name;
    if (typeof name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || !safePath(name) ||
        !body.trim() || typeof frontmatter.description !== 'string' || !frontmatter.description.trim()) {
      throw new Error('技能需要有效的 name、description 和正文 · ' + g.md.path);
    }
    g.name = name;
    g.description = frontmatter.description.trim().slice(0, 260);
    g.digest = stamp(g.files);
  });
  if (new Set(groups.map(g => g.name)).size !== groups.length) throw new Error('仓库中有同名技能，请使用具体子目录链接');
  return { source, revision, groups: groups.sort((a,b) => a.name.localeCompare(b.name)) };
}

export async function downloadSelection(snapshot, wanted) {
  const { source: { repo }, revision } = snapshot;
  const files = snapshot.groups.filter(g => wanted.has(g.name)).flatMap(g => g.files);
  if (files.length > 8000 || files.reduce((n,f) => n + f.size, 0) > GITHUB_LIMIT) {
    throw new Error('选中内容超过 8000 个文件或 160 MB，请分次导入');
  }
  if (files.length <= 12) {
    await parallel(files, async f => { const data = await raw(repo, revision, f); f.data = () => data; });
    return;
  }
  // Avoid thousands of raw requests. Never extract an archive or rely on its paths.
  const bytes = await request('https://codeload.github.com/' + repo + '/zip/' + revision, GITHUB_LIMIT, 180000);
  const entries = new AdmZip(bytes).getEntries();
  if (entries.length > 30000) throw new Error('GitHub 压缩包条目过多');
  const lookup = new Map(entries.filter(e => !e.isDirectory).map(e => [e.entryName.slice(e.entryName.indexOf('/') + 1), e]));
  for (const file of files) {
    const entry = lookup.get(file.path);
    if (!entry || entry.header.size !== file.size) throw new Error('GitHub 压缩包缺少文件或长度不一致 · ' + file.path);
    file.data = () => verify(file, entry.getData());
  }
}

export async function localStamp(dir) {
  const files = [];
  let size = 0;
  async function walk(base, prefix) {
    for (const item of await readdir(base, { withFileTypes: true })) {
      const file = join(base, item.name);
      if (item.isDirectory() && !item.isSymbolicLink()) await walk(file, prefix + item.name + '/');
      else {
        if (!item.isFile() || files.length >= 8000 || (size += (await lstat(file)).size) > GITHUB_LIMIT) throw new Error('本地包含额外文件或链接');
        files.push({ rel: prefix + item.name, sha: blob(await readFile(file)) });
      }
    }
  }
  const stat = await lstat(dir).catch(e => { if (e.code !== 'ENOENT') throw e; });
  if (!stat) return undefined;
  if (!stat.isDirectory() || stat.isSymbolicLink()) return 'foreign';
  await walk(dir, '');
  return stamp(files);
}
