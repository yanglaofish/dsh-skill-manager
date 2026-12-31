// The index never contains paths to skill files. A package references the
// frontmatter name, exactly like the session provider and the workspace API.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWrite } from './safe-storage.js';
import { managerError } from './panel-messages.js';

const object = v => v && typeof v === 'object' && !Array.isArray(v);
const names = a => Array.isArray(a) && a.every(n => typeof n === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(n));
const ids = a => Array.isArray(a) && a.every(id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id));
const digests = v => object(v) && names(Object.keys(v)) && Object.values(v).every(hash => typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash));
const validGithub = s => s === undefined || (object(s) &&
  typeof s.repo === 'string' && /^[\w-]+\/[\w.-]+$/.test(s.repo) &&
  typeof s.ref === 'string' && typeof s.path === 'string' && /^[a-f0-9]{40}$/.test(s.revision) &&
  digests(s.tracked));

export function packageName(input) {
  const name = typeof input === 'string' ? input.trim().normalize('NFC') : '';
  if (!name || name.length > 64 || /[\x00-\x1f\x7f/\\]/.test(name) || /^\.+$/.test(name)) {
    throw managerError('packageName');
  }
  return name;
}

// Never infer a GitHub owner from a local path. An explicit owner/repo label
// wins, otherwise keep only the top-level folder of a relative import.
export function sourceLabel(repository, path) {
  const label = typeof repository === 'string' ? repository.trim() : '';
  if (label) {
    const short = label.replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(short) || short.length > 160 || short.split('/').some(s => /^\.+$/.test(s))) {
      throw managerError('repositoryLabel');
    }
    return short;
  }
  const folder = typeof path === 'string' ? path.replaceAll('\\', '/').match(/^([^/:]+)\//)?.[1] : '';
  return folder && !/^[.]+$|[\x00-\x1f\x7f]/.test(folder) ? folder.slice(0, 160) : '';
}

export async function readPackageIndex(root) {
  let raw;
  try { raw = await readFile(join(root, 'packages.json'), 'utf8'); }
  catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return { version: 1, packages: [], sources: {}, workspaces: {} };
  }
  const value = JSON.parse(raw);
  if (value?.version !== 1 || !Array.isArray(value.packages)
    || !value.packages.every(p => object(p) && ids([p.id]) && typeof p.name === 'string' && names(p.members) && validGithub(p.github))
    || !object(value.sources) || !Object.values(value.sources).every(s => typeof s === 'string')
    || !object(value.workspaces) || !Object.values(value.workspaces).every(s => object(s) && ids(s.ids) && names(s.owned)
      && (s.copies === undefined || digests(s.copies)))) {
    throw managerError('packageIndex');
  }
  return value;
}

export function writePackageIndex(root, value) {
  return atomicWrite(join(root, 'packages.json'), JSON.stringify(value, null, 2));
}

export function membersOf(index, selected) {
  const wanted = new Set(selected);
  return new Set(index.packages.flatMap(p => wanted.has(p.id) ? p.members : []));
}

// Disk is the source of truth for workspaces. Keep track of exactly which
// names were enabled by packages, so enabling a group never takes ownership
// of a pre-existing manual pick. Missing members are per-scope opt-outs.
export function selectionFrom(index, state, enabled) {
  const selected = state?.ids ?? [];
  const owned = new Set(state?.owned);
  const current = new Set(enabled);
  return {
    ids: selected,
    manual: [...current].filter(n => !owned.has(n)),
    excluded: [...membersOf(index, selected)].filter(n => !current.has(n)),
  };
}

export function effectiveSelection(index, selection) {
  const { ids: selected, manual, excluded } = selection;
  if (!ids(selected) || !names(manual) || !names(excluded)) throw managerError('packageSelection');
  const remaining = new Set(selected);
  const active = index.packages.filter(p => remaining.has(p.id)).map(p => p.id);
  const skipped = new Set(excluded);
  const individual = new Set(manual);
  const owned = [...membersOf(index, active)].filter(n => !skipped.has(n) && !individual.has(n));
  return { ids: active, owned, enabled: [...new Set([...manual, ...owned])] };
}

export function changePackage(selection, pkg, enable) {
  const selected = new Set(selection.ids);
  if (enable) selected.add(pkg.id);
  else selected.delete(pkg.id);
  const restore = new Set(enable ? pkg.members : []);
  return { ...selection, ids: [...selected], excluded: selection.excluded.filter(n => !restore.has(n)) };
}

export function packageView(index, selection, enabled) {
  const active = new Set(selection?.ids);
  return index.packages.map(p => ({
    ...p, active: active.has(p.id), enabledCount: p.members.filter(n => enabled.has(n)).length,
  }));
}
