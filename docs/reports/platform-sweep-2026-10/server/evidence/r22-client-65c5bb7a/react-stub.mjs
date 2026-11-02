export function useRef(v) { return { current: v }; }
export function useState(v) { const box = globalThis.__probe.state; return [box.value ?? v, (n) => { box.value = typeof n === 'function' ? n(box.value) : n; box.log.push(box.value); }]; }
export function useEffect() {}
export default { useRef, useState, useEffect };
