import { nativeReplyCursor } from '../../main/feed/nativeReplyPage.js';
import ErrorToast from '../../platform/ErrorToast.jsx';

export default function ReplyContinuation({ thread, model }) {
  const state = model.replyReads[thread.id];
  if (!nativeReplyCursor(thread) && !state?.error) return null;
  return <div className="rora-reply-continuation">
    <ErrorToast message={state?.error} id="reply-continuation-error" />
    {!state?.blocked ? <button type="button" disabled={model.loading || state?.loading}
      onClick={() => model.loadReplies(thread.id)}>{state?.loading ? 'Loading replies…' : state?.error ? 'Try again' : 'Load more replies'}</button> : null}
  </div>;
}
