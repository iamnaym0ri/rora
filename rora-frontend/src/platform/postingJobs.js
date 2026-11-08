// The router may unmount the composer; the account still owns its submission.
// Durable recovery remains in each composer's journal, never in this UI store.
import { unusableFileError, unusableFileMessage } from './mediaRefusal.js';
export const POSTING_UNKNOWN = 'Posting could not be confirmed. Your draft is kept. Try again to check the same post.';
export const POSTING_REFUSED = "A post wasn't published. It didn't meet the rules for posting here.";
export const POSTING_REMOVED = 'A post was removed.';
export const POSTING_UNAVAILABLE = 'This post is no longer available.';
export const POSTING_LATER_UNKNOWN = 'This post could not be loaded. Your draft is kept. Try again to check it.';
const laterMessage = outcome => outcome === 'removed' ? POSTING_REMOVED : outcome === 'unavailable' ? POSTING_UNAVAILABLE : POSTING_LATER_UNKNOWN;

export function createPostingJobs({ boundary, url = URL, onPosted = () => {}, onUnconfirmed = () => {} }) {
  const jobs = new Map(), listeners = new Set();
  let snapshot = [];
  const emit = () => { snapshot = [...jobs.values()].map(job => job.view); listeners.forEach(fn => fn()); };
  const remove = key => {
    const job = jobs.get(key);
    if (job?.ownedUrl) url.revokeObjectURL(job.view.thumbnail);
    jobs.delete(key); emit();
  };
  boundary.onReset(() => { [...jobs.keys()].forEach(remove); });
  const live = job => jobs.get(job.view.key) === job && boundary.current(job.generation)
    && String(boundary.account()) === String(job.account);
  const run = job => {
    if (!live(job) || job.flight) return job.flight || Promise.resolve(null);
    job.view = { ...job.view, state: job.later ? 'error' : 'posting', message: job.later ? job.view.message : '' }; emit();
    const progress = value => {
      if (!live(job)) return;
      // Upload bytes occupy 90%; the remaining step is the create receipt.
      const percent = Math.max(0, Math.min(90, Math.floor(Number(value) || 0)));
      job.view = { ...job.view, percent }; emit();
    };
    job.flight = Promise.resolve().then(() => live(job) ? job.submit(progress) : null).then(result => {
      if (!live(job)) return null;
      remove(job.view.key); if (!job.later) onPosted(); return result;
    }, error => {
      if (live(job)) {
        job.view = { ...job.view, state: 'error', message: unusableFileError(error)
          ? `${unusableFileMessage(error.response.data.code)} Your draft is kept.`
          : job.later ? laterMessage(error?.postingOutcome)
          : error?.postingOutcome === 'removed' ? POSTING_REMOVED
            : error?.postingOutcome === 'unavailable' ? POSTING_UNAVAILABLE
              : error?.postingRefused ? POSTING_REFUSED : POSTING_UNKNOWN };
        if (job.view.message === POSTING_UNKNOWN && !job.reported) {
          job.reported = true;
          try { onUnconfirmed(); } catch { /* diagnostics cannot affect recovery */ }
        }
        emit();
      }
      return null;
    }).finally(() => { job.flight = null; });
    return job.flight;
  };
  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    snapshot: () => snapshot,
    has: key => jobs.has(key),
    resolveProblem(key) { if (jobs.get(key)?.later) remove(key); },
    problem({ key, account, outcome, check, restore, dismiss }) {
      if (!account || String(boundary.account()) !== String(account)) return;
      const previous = jobs.get(key);
      if (previous) { previous.view = { ...previous.view, message: laterMessage(outcome), canRestore: !!restore }; previous.restore = restore; emit(); return; }
      jobs.set(key, { account, generation: boundary.capture(), later: true, submit: check, restore, onDismiss: dismiss,
        view: { key, thumbnail: '', state: 'error', message: laterMessage(outcome), canRestore: !!restore } }); emit();
    },
    async restore(key) {
      const job = jobs.get(key); if (!job?.restore || !live(job) || job.flight) return;
      try { await job.restore(); if (live(job)) { job.view = { ...job.view, canRestore: false, message: 'Your draft is restored. Open the composer to edit it.' }; emit(); } }
      catch { if (live(job)) { job.view = { ...job.view, message: 'The draft could not be restored. If another draft is saved, finish it first. Your earlier draft is kept.' }; emit(); } }
    },
    start({ key, account, file, thumbnail, submit }) {
      if (!account || String(boundary.account()) !== String(account)) throw Error('Account changed. Your draft is kept.');
      if (jobs.has(key)) return run(jobs.get(key));
      const ownedUrl = Boolean(file), image = file ? url.createObjectURL(file) : thumbnail || '';
      const job = { account, generation: boundary.capture(), submit, ownedUrl,
        view: { key, thumbnail: image, state: 'posting', percent: 0, message: '' } };
      jobs.set(key, job); return run(job);
    },
    retry(key) { const job = jobs.get(key); return job ? run(job) : Promise.resolve(null); },
    dismiss(key) { const job = jobs.get(key); if (job?.view.state === 'error') { job.onDismiss?.(); remove(key); } },
  };
}
