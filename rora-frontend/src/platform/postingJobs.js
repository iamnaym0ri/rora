// The router may unmount the composer; the account still owns its submission.
// Durable recovery remains in each composer's journal, never in this UI store.
import { unusableFileError, unusableFileMessage } from './mediaRefusal.js';
export const POSTING_UNKNOWN = 'Posting could not be confirmed. Your draft is kept. Try again to check the same post.';
export const POSTING_REFUSED = "A post wasn't published. It didn't meet the rules for posting here.";
export const POSTING_REMOVED = 'A post was removed.';
export const POSTING_UNAVAILABLE = 'This post is no longer available.';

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
    job.view = { ...job.view, state: 'posting', message: '' }; emit();
    const progress = value => {
      if (!live(job)) return;
      // Upload bytes occupy 90%; the remaining step is the create receipt.
      const percent = Math.max(0, Math.min(90, Math.floor(Number(value) || 0)));
      job.view = { ...job.view, percent }; emit();
    };
    job.flight = Promise.resolve().then(() => live(job) ? job.submit(progress) : null).then(result => {
      if (!live(job)) return null;
      remove(job.view.key); onPosted(); return result;
    }, error => {
      if (live(job)) {
        job.view = { ...job.view, state: 'error', message: unusableFileError(error)
          ? `${unusableFileMessage(error.response.data.code)} Your draft is kept.`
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
    start({ key, account, file, thumbnail, submit }) {
      if (!account || String(boundary.account()) !== String(account)) throw Error('Account changed. Your draft is kept.');
      if (jobs.has(key)) return run(jobs.get(key));
      const ownedUrl = Boolean(file), image = file ? url.createObjectURL(file) : thumbnail || '';
      const job = { account, generation: boundary.capture(), submit, ownedUrl,
        view: { key, thumbnail: image, state: 'posting', percent: 0, message: '' } };
      jobs.set(key, job); return run(job);
    },
    retry(key) { const job = jobs.get(key); return job ? run(job) : Promise.resolve(null); },
    dismiss(key) { if (jobs.get(key)?.view.state === 'error') remove(key); },
  };
}
