// One sequential foreground poller. No URLs or progress receipts are persisted.
export function createMediaDeliveryTracker({ fetchStatus, notify, schedule = setTimeout, now = Date.now }) {
  const pending = new Map();
  let running = false;
  let expired = false;
  const tick = async () => {
    for (const [ticket, started] of pending) {
      if (now() - started > 300_000) {
        pending.delete(ticket);
        expired = true;
        notify('unconfirmed');
        continue;
      }
      try {
        const progress = await fetchStatus(ticket);
        if (progress.complete === true) pending.delete(ticket);
        else if (progress.state === 'retrying') notify('retrying');
      } catch { notify('unconfirmed'); }
    }
    if (pending.size) schedule(tick, 5000);
    else { running = false; if (!expired) notify('complete'); }
  };
  return ticket => {
    if (!ticket) return;
    if (ticket === 'unconfirmed') { notify('unconfirmed'); return; }
    // A newer global generation includes earlier outstanding changes. Retain
    // a bounded queue while each receipt is being checked sequentially.
    if (pending.size >= 20) { notify('unconfirmed'); return; }
    pending.set(ticket, now());
    notify('pending');
    if (!running) { running = true; expired = false; schedule(tick, 1000); }
  };
}
