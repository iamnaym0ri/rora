import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { versePostingJobs } from './versePostingJobs.js';
import './versePostingIsland.css';

export default function VersePostingIsland() {
  const jobs = useSyncExternalStore(versePostingJobs.subscribe, versePostingJobs.snapshot, versePostingJobs.snapshot);
  if (!jobs.length) return null;
  return createPortal(<div className="verse-posting-islands" aria-label="Your posts">
    {jobs.map(job => <aside key={job.key} className="verse-posting-island" data-state={job.state}>
      {job.thumbnail ? <img className="verse-posting-thumbnail" src={job.thumbnail} alt="" /> : null}
      <div className="verse-posting-copy">
        {job.state === 'posting' ? <><span role="status">Posting…</span>
          <progress aria-label="Posting progress" max="100" value={job.percent} /></> : <>
          <p role="alert">{job.message}</p>
          <button type="button" onClick={() => void versePostingJobs.retry(job.key)}>Try again</button>
          {job.canRestore ? <button type="button" onClick={() => void versePostingJobs.restore(job.key)}>Restore draft</button> : null}
        </>}
      </div>
      {job.state === 'error' ? <button type="button" className="verse-posting-dismiss" aria-label="Dismiss posting error"
        onClick={() => versePostingJobs.dismiss(job.key)}><X size={20} aria-hidden="true" /></button> : null}
    </aside>)}
  </div>, document.body);
}
