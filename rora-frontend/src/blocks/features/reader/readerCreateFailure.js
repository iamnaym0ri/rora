import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';
// Set 8 typed intake outcomes. These describe failures, never permission to
// replay against the currently deployed B5 backend. Keep the original key.
export function readerCreateFailure(error, now = Date.now()) {
  const { status, data, headers } = error?.response || {};
  const code = data?.code;
  if (unusableFileError(error)) return {
    code, editable: data?.operation?.state === 'not_committed',
    notice: unusableFileMessage(code),
  };
  if (status === 410 && code === 'media_upload_expired') return {
    code, notice: 'The upload expired. Publication was not confirmed. Your draft and original request are kept; nothing was resent.',
  };
  if (status === 409 && code === 'media_upload_key_conflict') return {
    code, notice: 'The upload no longer matches this request. Publication was not confirmed. Your draft and original request are kept; nothing was resent.',
  };
  if (status === 503 && code === 'media_upload_transient') {
    const value = headers?.get?.('retry-after') ?? headers?.['retry-after'];
    const seconds = value == null || String(value).trim() === '' ? NaN : Number(value);
    const at = Number.isFinite(seconds) ? now + Math.max(0, seconds) * 1000 : Date.parse(value);
    return { code, retryAfterAt: Number.isFinite(at) ? Math.max(now, at) : null,
      notice: 'The upload service is temporarily unavailable. Your draft and original request are kept. Check publication later; nothing will be resent.' };
  }
  return null;
}
