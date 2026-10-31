import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';
import { isAutomaticPostCheck } from '../../../main/contracts/postAdmission.js';

// Native Showcase operations keep their own authority and publication result.
// A collection title is never an operation receipt.
export function showcaseSaveOutcome(result, editing = false) {
  if (result?.review?.status === 'in_review' && !isAutomaticPostCheck(result.review)) return { outcome: 'held', notice: `Your ${editing ? 'edit' : 'work'} is in review. Only you can see it until it’s checked.` };
  if (result?.review?.status === 'unknown') return { outcome: 'review_unknown', notice: 'Work saved. Its current review status could not be checked.' };
  return { outcome: 'visible', notice: 'Work saved' };
}

export function showcaseDefiniteFailure(error) {
  const code = error?.response?.data?.code || '';
  if (/IDEMPOTENCY_MISMATCH|COMMITTED_UNAVAILABLE|KEY_EXPIRED|media_upload_key_conflict/.test(code)) return false;
  return [400, 401, 403, 404, 409, 413, 415, 422, 429].includes(Number(error?.response?.status));
}

export function showcaseFailureNotice(error) {
  if (unusableFileError(error)) return unusableFileMessage(error.response.data.code);
  const code = error?.response?.data?.code || '';
  if (/COMMITTED_UNAVAILABLE/i.test(code)) return 'This work was saved but is no longer available. Your request is kept; it will not be published again.';
  if (/IDEMPOTENCY_MISMATCH|KEY_EXPIRED|media_upload_key_conflict/.test(code)) return 'The saved request needs reconciliation. Your draft and original request are kept; nothing was resent.';
  if (code === 'SHOWCASE_STALE_WRITE') return 'This work changed elsewhere. Your draft is kept. Reopen the work before applying your changes.';
  if (code === 'content_refused') return 'This wasn’t saved because it appears to break Rora’s rules. Change it and try again.';
  if (['invalid_media_bytes', 'unsupported_media_type', 'file_too_large'].includes(code)) return 'This file can’t be used. Choose another image. Your text is kept.';
  return error?.response?.data?.error || 'The save could not be confirmed. Your draft and original request are kept.';
}

export function showcaseWorkMatches(work, request) {
  if (!work || String(work.id) !== String(request.workId)) return false;
  if (String(work.visibility) !== String(request.visibility)) return false;
  return Object.entries(request.showcase || {}).every(([key, value]) => {
    if (key === 'resourceIds') return JSON.stringify((work[key] || []).map(String).sort()) === JSON.stringify((value || []).map(String).sort());
    if (key === 'coverResourceId') return String(work[key] || '') === String(value || '');
    return (work[key] ?? null) === (value ?? null);
  });
}

export async function reconcileShowcaseSave(actions, attempt) {
  if (attempt.result?.work?.id) return { confirmed: true, result: attempt.result };
  if (attempt.kind === 'edit') {
    const work = await actions.readWork(attempt.request.workId);
    if (showcaseWorkMatches(work, attempt.request)) return { confirmed: true, result: { work, review: { status: 'unknown' } } };
    return { confirmed: false, notice: 'The current work does not confirm your saved edit. Your original request is kept; nothing was resent.' };
  }
  // B6 publishes through the existing main_post receipt, but its result is
  // resolved through the native work authority, never rendered as a Main post.
  let absent = false;
  if (actions.readCreateReceipt && attempt.request?.idempotencyKey) {
    const receipt = await actions.readCreateReceipt(attempt.request.idempotencyKey);
    absent = receipt === null; // Only the typed operation_not_found read maps here.
    if (receipt?.state === 'committed' && receipt.committed === true
      && receipt.operationId === attempt.request.idempotencyKey && receipt.result?.id) {
      const work = await actions.readWork(receipt.result.id);
      if (work?.id && String(work.id) === String(receipt.result.id)) {
        return { confirmed: true, result: { work, review: { status: 'unknown' } } };
      }
    }
  }
  // A missing receipt alone says nothing about the deployed create handler.
  // C6-OP.1 requires a new, uncached capability read before EACH same-key send.
  if (absent && actions.readRuntime && actions.mayReplay) {
    let runtime;
    try { runtime = await actions.readRuntime({ fresh: true }); } catch { /* Read-only recovery below. */ }
    if (runtime?.operations?.keyedCreateReplay === true && await actions.mayReplay()) {
      const result = await actions.createWork(attempt.request);
      if (result?.work?.id) return { confirmed: true, result };
    }
  }
  await actions.checkWorks();
  return { confirmed: false, notice: 'Publication is still unconfirmed. Your original request and image are kept; nothing was resent.' };
}

// Read-only recovery of the canonical resource. A stale/denied/unreadable work
// never authorizes another mutation or supplies a newer CAS coordinate.
export async function checkShowcaseMutation(readWork, operation) {
  try {
    const work = await readWork(operation.workId);
    return operation.kind === 'feature' && work?.featured === operation.request.featured
      ? { confirmed: true, work } : { confirmed: false };
  } catch (error) {
    if (operation.kind === 'delete' && error?.response?.status === 404) return { confirmed: true, work: null };
    throw error;
  }
}
