// Owner Q10, 21 Oct. Only definite file refusals receive this outcome.
export const UNUSABLE_FILE_MESSAGE = "this file can't be used";
const CODES = new Set(['invalid_media_bytes', 'unsupported_media_type', 'file_too_large']);
export function unusableFileCode(code) { return CODES.has(String(code || '').toLowerCase()); }
export function unusableFileError(error) {
  return Number(error?.response?.status) === 400 && unusableFileCode(error?.response?.data?.code)
    && error?.response?.data?.reason !== 'request_body_too_large';
}
