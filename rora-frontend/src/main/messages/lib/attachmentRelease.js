// Source activation authorized by MAIN-B4 release findings #242 and the owner's
// 2026-10-17 04:05Z decision. This candidate must ship only with the combined
// release's backend/schema/storage/proxy/processing receipts. This reference is
// the source authorization, not a claim that operator capacity is already live.
// Never infer readiness from a route response or a device/environment override.
// Server refusals stay fail-closed; rollback keeps saved status reads/journals.
export const MESSAGE_ATTACHMENT_RELEASE = Object.freeze({
  enabled: true,
  receipt: 'MAIN-B4:cf711940-b3ab-408f-8d78-737ab1906e96:B4-08.5-ACT',
});
export const MESSAGE_ATTACHMENT_BYTES = 50_000_000;
export const MESSAGE_UPLOAD_TIMEOUT_MS = 240_000;
