// Server-selected profiles, shared with the disposable image decoder. Never
// accept a byte limit or profile from multipart fields or file metadata.
export const MESSAGE_ATTACHMENT_MAX_BYTES = 50_000_000;
export const LEGACY_UPLOAD_MAX_BYTES = 12 * 1024 * 1024;
// Keep the old one-active/four-waiting decoder input budget when a message
// file is larger. This covers admitted decoder inputs, not HTTP body buffers
// or native decoder allocations; those retain their separate limits.
export const IMAGE_DECODE_INPUT_BUDGET_BYTES = 5 * LEGACY_UPLOAD_MAX_BYTES;

export function uploadByteLimitForProfile(profile) {
  switch (profile) {
    case 'legacy': return LEGACY_UPLOAD_MAX_BYTES;
    case 'message': return MESSAGE_ATTACHMENT_MAX_BYTES;
    default: throw new Error('invalid_upload_byte_profile');
  }
}
