// One sequential foreground poller. No URLs or progress receipts are persisted.
export function createMediaDeliveryTracker({ fetchStatus, notify, schedule = setTimeout, now = Date.now }) {
  const pending = new Map();
  const settled = new Map();
  let running = false;
  let expired = false;
  let lastState = null;
  const report = state => {
    if (lastState === state) return;
    lastState = state;
    notify(state);
  };
  const remember = ticket => {
    // Receipts expire after 15 minutes. Keep duplicate responses from starting
    // a new poller after the same receipt has already finished or timed out.
    settled.set(ticket, now());
    if (settled.size > 100) settled.delete(settled.keys().next().value);
  };
  const tick = async () => {
    let retrying = false;
    for (const [ticket, started] of pending) {
      if (now() - started > 300_000) {
        pending.delete(ticket);
        remember(ticket);
        expired = true;
        continue;
      }
      try {
        const progress = await fetchStatus(ticket);
        if (progress.complete === true) {
          pending.delete(ticket);
          remember(ticket);
        } else if (progress.state === 'retrying' || progress.state === 'unconfirmed') retrying = true;
      } catch { retrying = true; }
    }
    if (expired) report('unconfirmed');
    else if (retrying) report('retrying');
    if (pending.size) schedule(tick, 5000);
    else { running = false; if (!expired) report('complete'); }
  };
  return ticket => {
    if (!ticket) return;
    if (ticket === 'unconfirmed') { expired = true; report('unconfirmed'); return; }
    for (const [known, finished] of settled) {
      if (now() - finished > 900_000) settled.delete(known);
    }
    if (pending.has(ticket) || settled.has(ticket)) return;
    // A newer global generation includes earlier outstanding changes. Retain
    // a bounded queue while each receipt is being checked sequentially.
    if (pending.size >= 20) { expired = true; remember(ticket); report('unconfirmed'); return; }
    pending.set(ticket, now());
    report('pending');
    if (!running) { running = true; expired = false; schedule(tick, 1000); }
  };
}
