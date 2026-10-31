// Owner Q10, 21 Oct. Only definite file refusals receive this outcome.
export const UNUSABLE_FILE_MESSAGE = "this file can't be used";
export const SCAN_LIMIT_MESSAGE = 'This file is too large to check.';
const CODES = new Set(['invalid_media_bytes', 'unsupported_media_type', 'file_too_large', 'file_too_large_to_check']);
// CS-1 adds a specific size limit. Other refusals keep the owner's generic
// copy: neither the scanner's reason nor a provider response is displayed.
export function unusableFileMessage(code) {
  return String(code || '').toLowerCase() === 'file_too_large_to_check' ? SCAN_LIMIT_MESSAGE : UNUSABLE_FILE_MESSAGE;
}
// Older durable rows contain copy, not a code. Recognize both generations
// when recovering a refused message; never offer to reselect a refused file.
export function isUnusableFileMessage(message) {
  return message === UNUSABLE_FILE_MESSAGE || message === SCAN_LIMIT_MESSAGE;
}
export function unusableFileCode(code) { return CODES.has(String(code || '').toLowerCase()); }
export function unusableFileError(error) {
  return Number(error?.response?.status) === 400 && unusableFileCode(error?.response?.data?.code)
    && error?.response?.data?.reason !== 'request_body_too_large';
}
