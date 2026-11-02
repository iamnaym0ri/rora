import { useMemo, useRef } from 'react';
import { useDurableDraft } from './useDurableDraft.js';
export function useDurableFields(scope, initial, options) {
  const keys = useRef(Object.keys(initial));
  const [value, set, recovery] = useDurableDraft(scope, initial, options);
  const setters = useMemo(() => Object.fromEntries(keys.current.map(key => [
    `set${key[0].toUpperCase()}${key.slice(1)}`,
    next => set(previous => ({ ...previous, [key]: typeof next === 'function' ? next(previous[key]) : next })),
  ])), [set]);
  return [{ ...initial, ...value }, setters, recovery];
}
