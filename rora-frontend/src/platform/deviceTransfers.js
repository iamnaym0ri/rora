let active = null;
const observers = new Set();
const emit = () => observers.forEach(fn => fn());
export const transferSnapshot = () => active;
export const observeTransfers = fn => { observers.add(fn); return () => observers.delete(fn); };
export function finishDeviceTransfer(result = { ok: false, reason: 'cancelled' }) {
  const prior = active;
  active = null;
  emit();
  prior?.resolve(result);
}
export function exportNativeAttachment(attachment) {
  if (active) return Promise.resolve({ ok: false, reason: 'busy' });
  return new Promise(resolve => {
    active = { id: crypto.randomUUID(), attachment, resolve };
    emit();
  });
}
