import { settingRestriction } from './settingRestrictions.js';
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Incoming keys define the schema. Preserve only local changes relative to the
// previous server snapshot; a fresh parent/minor restriction wins for its field.
export function reconcileSettingsDraft(before, draft, incoming, meta, prefix = '') {
  const adjusted = [];
  const walk = (old, local, fresh, path) => {
    if (object(fresh)) return Object.fromEntries(Object.keys(fresh).filter(key => !['__proto__', 'prototype', 'constructor'].includes(key))
      .map(key => [key, walk(old?.[key], local?.[key], fresh[key], path ? `${path}.${key}` : key)]));
    if (local === undefined || equal(old, local)) return fresh;
    if (settingRestriction(meta, path).permits(local)) return local;
    adjusted.push(path); return fresh;
  };
  return { draft: walk(before, draft, incoming, prefix), adjusted };
}
