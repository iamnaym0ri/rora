// Keep one copy of long prose in the existing recovery journal. The submitted
// caption is derived by the exact create normalization, and verified before
// compacting. Other metadata stays byte-for-byte JSON-equivalent.
export function packReaderDraft(draft) {
  const attempt = draft?.publishAttempt;
  if (!attempt?.meta || attempt.meta.caption !== String(draft.body || '').trim().slice(0, 250000)) return draft;
  const { caption: _caption, ...meta } = attempt.meta;
  return { ...draft, publishAttempt: { ...attempt, meta, captionFromBody: true } };
}

export function unpackReaderDraft(draft) {
  const attempt = draft?.publishAttempt;
  if (!attempt?.captionFromBody) return draft;
  const { captionFromBody: _marker, ...rest } = attempt;
  return { ...draft, publishAttempt: { ...rest, meta: { ...attempt.meta, caption: String(draft.body || '').trim().slice(0, 250000) } } };
}
