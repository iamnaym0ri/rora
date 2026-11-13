// Release 2.2.17, owner item 6: "that 'Can't reach Rora' overlay keeps popping up even though it still works fine,
// it should only pop up when there is an actual problem, not when there is a slight blip in network connection…
// when the server is completely down or total internet connection loss, so please make it less sensitive."
//
// One failed request used to be enough: a single timeout or dropped reply (a background read on a weak signal, a
// network hand-over) raised the full-screen notice. Now a failure only raises it when a separate connection check
// confirms the problem twice, a short pause apart. If the check gets through either time, it was a blip: the
// failed request's own screen still shows its own error in place, and nothing covers the app. Concurrent failures
// share one confirmation, and a fresh answer is reused for a few seconds.
export function createOutageConfirmer({
  probe,
  retryDelayMs = 2500,
  reuseMs = 5000,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  let flight = null;
  let last = null;
  const reachable = async () => {
    try {
      await probe();
      return true;
    } catch {
      return false;
    }
  };
  return function confirmOutage() {
    if (last && now() - last.at < reuseMs) return Promise.resolve(last.real);
    if (flight) return flight;
    flight = (async () => {
      let real = !(await reachable());
      if (real) {
        await sleep(retryDelayMs);
        real = !(await reachable());
      }
      last = { at: now(), real };
      return real;
    })().finally(() => {
      flight = null;
    });
    return flight;
  };
}
