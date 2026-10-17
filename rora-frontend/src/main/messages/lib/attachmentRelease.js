// C-8.3 binds the server capacity proof and unchanged transport limits. The
// owner's Cloudflare receipt satisfies the body limit; matching worker/env and
// storage-path release receipts are still required before combined delivery.
// This source receipt is not a claim that operator settings are already live.
// Never infer readiness from a route response or a device/environment override.
// Server refusals stay fail-closed; rollback keeps saved status reads/journals.
export const MESSAGE_ATTACHMENT_RELEASE = Object.freeze({
  enabled: true,
  receipt: 'C-8.3/aee2b9a5',
});
export const MESSAGE_ATTACHMENT_BYTES = 50_000_000;
export const MESSAGE_UPLOAD_TIMEOUT_MS = 240_000;
