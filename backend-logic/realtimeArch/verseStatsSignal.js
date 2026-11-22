// REFINEMENT List 02 S1: the one call every post-stat writer makes after its write commits.
//
// Deliberately tiny: writers in shared/ and moderationArch/ import it without pulling the Verse stats builder (and
// its database reads) into their module graph. It never throws and never waits: the event is an optimisation on top
// of a write that is already readable over HTTP. With the realtime gateway off it does nothing at all.
import { realtimeEnabled } from "./realtimeContract.js";

const ID_RE = /^[1-9][0-9]{0,17}$/;
let loading = null;
const load = () => (loading ||= import("../roraArch/services/verseStatsEvents.js").catch((err) => { loading = null; throw err; }));

/** A post's stats may have changed (a star, like, comment, view, share or save on it). */
export function signalVersePostStats(postId) {
  const id = postId == null ? "" : String(postId).trim();
  if (!ID_RE.test(id) || !realtimeEnabled()) return false;
  load().then((m) => m.noteVersePostStatsChanged(id)).catch(() => {});
  return true;
}

/** A moderation decision on a comment: the post it is on may have a different comment count. */
export function signalVerseCommentStats(commentId) {
  const id = commentId == null ? "" : String(commentId).trim();
  if (!ID_RE.test(id) || !realtimeEnabled()) return false;
  load().then((m) => m.noteCommentStatsChanged(id)).catch(() => {});
  return true;
}
