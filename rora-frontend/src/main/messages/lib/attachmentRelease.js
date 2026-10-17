// Enabled only by the reviewed combined release, after matching backend,
// schema/storage/proxy/processing receipts. Never infer readiness from a route
// response or a device/environment override. Rollback keeps saved status reads.
export const MESSAGE_ATTACHMENT_RELEASE = Object.freeze({ enabled: false, receipt: null });
export const MESSAGE_ATTACHMENT_BYTES = 50_000_000;
export const MESSAGE_UPLOAD_TIMEOUT_MS = 240_000;
