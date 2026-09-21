const dismissals = [];
export function registerNativeDismiss(dismiss) {
  dismissals.push(dismiss);
  return () => { const i = dismissals.lastIndexOf(dismiss); if (i >= 0) dismissals.splice(i, 1); };
}
export function dismissNativeTop() {
  const dismiss = dismissals.at(-1);
  if (!dismiss) return false;
  dismiss();
  return true;
}
