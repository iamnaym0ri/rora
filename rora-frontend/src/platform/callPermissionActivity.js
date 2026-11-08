// Only an operation that is actually asking for call capture may defer iOS's
// foreground-inactive event. Android appStateChange(false) is onStop; iOS pause
// is didEnterBackground. Neither is a permission prompt and neither is deferred.
export function createCallPermissionActivity({ schedule = setTimeout, cancelTimer = clearTimeout, maxMs = 45000 } = {}) {
  let active = true;
  const prompts = new Set(), listeners = new Set();
  const publish = value => { for (const fn of listeners) fn(value); };
  const cancel = () => { for (const prompt of [...prompts]) prompt.end(false); };
  return {
    isActive: () => active,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setActive(value, platform) {
      active = Boolean(value);
      if (active) {
        for (const prompt of [...prompts]) if (prompt.settled) prompt.end(true);
        publish(true);
      } else if (platform !== 'ios' || !prompts.size) {
        cancel(); publish(false);
      }
    },
    background() { active = false; cancel(); publish(false); },
    cancel,
    begin() {
      if (!active) return null;
      let resolve, timer;
      const done = new Promise(r => { resolve = r; });
      const prompt = {
        live: true, settled: false, done,
        end(ok) {
          if (!prompt.live) return;
          prompt.live = false; cancelTimer(timer); prompts.delete(prompt); resolve(ok);
        },
        settle() { prompt.settled = true; if (active) prompt.end(true); },
      };
      prompts.add(prompt);
      timer = schedule(() => { prompt.end(false); if (!active) { cancel(); publish(false); } }, maxMs);
      return prompt;
    },
  };
}

export const callPermissionActivity = createCallPermissionActivity();

// A permission promise may never settle, or may yield tracks after departure.
// Bound the wait without abandoning ownership of those late tracks.
export async function runOwnedCallCapture(operation, { activity = callPermissionActivity, release = () => {} } = {}) {
  const prompt = activity.begin();
  if (!prompt) throw new DOMException('Call capture interrupted', 'AbortError');
  let value, received = false, failure;
  void Promise.resolve().then(operation).then(result => {
    if (!prompt.live) { release(result); return; }
    value = result; received = true; prompt.settle();
  }, error => { failure = error; prompt.settle(); });
  const allowed = await prompt.done;
  if (!allowed) {
    if (received) release(value);
    throw new DOMException('Call capture interrupted', 'AbortError');
  }
  if (failure) throw failure;
  return value;
}
