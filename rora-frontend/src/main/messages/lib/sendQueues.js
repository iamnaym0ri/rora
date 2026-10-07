/**
 * DM send queues, one per conversation (media-safety contract §3).
 *
 * C5 had one queue for every conversation, and a message waiting out a retry
 * held it: a media send that kept failing delayed texts everywhere (8B/WA
 * findings). Here each conversation has its own queue, and a message that has
 * to wait before its next try leaves the queue on a timer, so the messages
 * behind it go on. Its wait can be cut short (`job.wake()`), for instance when
 * a load shows the server already has it.
 *
 * `deliver(job)` makes one delivery pass and resolves to `{ retryInMs }` when
 * the job should be tried again later, or to anything else when it is done
 * (sent, stopped, or abandoned). It never throws to the queue.
 */
export function createSendQueues({ deliver, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (timer) => clearTimeout(timer) }) {
  const queues = new Map();
  const running = new Set();
  const waiting = new Map();
  const keyOf = (threadId) => String(threadId);
  const queueOf = (threadId) => {
    const key = keyOf(threadId);
    if (!queues.has(key)) queues.set(key, []);
    return queues.get(key);
  };

  function schedule(job, ms) {
    const timer = setTimer(() => {
      waiting.delete(job);
      job.wake = null;
      enqueue(job);
    }, Math.max(0, Number(ms) || 0));
    waiting.set(job, timer);
    job.wake = () => {
      if (!waiting.has(job)) return;
      clearTimer(waiting.get(job));
      waiting.delete(job);
      job.wake = null;
      enqueue(job, { front: true });
    };
  }

  async function drain(threadId) {
    const key = keyOf(threadId);
    if (running.has(key)) return;
    running.add(key);
    try {
      const queue = queueOf(threadId);
      while (queue.length > 0) {
        const job = queue[0];
        let outcome;
        try { outcome = await deliver(job); } catch { outcome = undefined; }
        // The job may have been taken out meanwhile; remove it by identity.
        const index = queue.indexOf(job);
        if (index >= 0) queue.splice(index, 1);
        if (outcome && Number.isFinite(outcome.retryInMs)) schedule(job, outcome.retryInMs);
      }
    } finally {
      running.delete(key);
    }
  }

  function enqueue(job, { front = false } = {}) {
    const queue = queueOf(job.threadId);
    if (front) queue.unshift(job); else queue.push(job);
    void drain(job.threadId);
  }

  return {
    enqueue,
    /** Jobs queued (any conversation) or waiting out a retry. */
    jobs: () => [...[...queues.values()].flat(), ...waiting.keys()],
    /** Jobs currently being delivered or waiting to try again. */
    inFlight: () => [...[...queues.values()].map((queue) => queue[0]).filter((job) => job?.started), ...waiting.keys()],
    busy: (threadId) => running.has(keyOf(threadId)) || queueOf(threadId).length > 0 || [...waiting.keys()].some((job) => keyOf(job.threadId) === keyOf(threadId)),
    has: (predicate) => [...[...queues.values()].flat(), ...waiting.keys()].some(predicate),
  };
}
