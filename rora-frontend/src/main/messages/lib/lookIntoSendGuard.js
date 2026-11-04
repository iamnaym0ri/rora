// The legacy text/provider-GIF route has no operation-status contract. Save
// uncertainty BEFORE dispatch. Reloading, or a failed read, cannot imply that
// the request was not received. A subsequent send needs an explicit user exit.
export async function guardLookIntoSend({ draft, text, hasMedia, persist, current, post }) {
  if (draft.sendGuard?.unknown) throw Object.assign(Error('Delivery is not confirmed.'), { code: 'look_into_send_unconfirmed' });
  const sendGuard = { text, hasMedia, unknown: true };
  if (!await persist({ ...draft, sendGuard }) || !current()) {
    throw Object.assign(Error('Your message could not be saved safely.'), { code: 'look_into_send_not_saved' });
  }
  return post();
}

export function lookIntoSendFailure(error, text, hasMedia) {
  // Only explicit refusal statuses on this single, first request establish
  // non-delivery. Never infer it from a timeout, 5xx, missing ID or history.
  const status = Number(error?.response?.status || 0);
  const data = error?.response?.data || {};
  const ambiguous = data.reason === 'operation_committed' || data.code === 'held_text_outcome_unknown' || data.definite === false;
  const refused = !ambiguous && [400, 401, 403, 413, 415, 422, 429].includes(status)
    || error?.code === 'look_into_send_not_saved';
  return { text, hasMedia, unknown: !refused };
}

export function clearLookIntoSendGuard(value) {
  const { sendGuard: _sendGuard, ...draft } = value;
  return draft;
}

export function restoreLookIntoGuardDraft(value) {
  if (!value.sendGuard?.unknown) return null;
  const original = String(value.sendGuard.text || '');
  if (String(value.text || '').trim() && String(value.text).trim() !== original.trim()) return null;
  return clearLookIntoSendGuard({ ...value, text: original, files: [], gifHint: false });
}
