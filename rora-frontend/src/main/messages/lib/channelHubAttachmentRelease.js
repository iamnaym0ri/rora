// Channel Hub messages (the Verse and Look Into replies into a channel): how
// many attachments one message carries. One until the server takes up to five
// (docs/reports/verse-batch6/stage2/contract-channel-hub-multi-attachment.md);
// then 5 with the server's receipt, in the same commit as the iPhone build.
// Never inferred from a route response (as attachmentRelease.js).
export const CHANNEL_HUB_ATTACHMENT_RELEASE = Object.freeze({
  maxFiles: 1,
  receipt: null,
});
// Stage slots per send identity once more than one is released: a removed
// file's stage stays until cleanup, so a slot is never reused within one send.
export const CHANNEL_HUB_STAGE_SLOTS = 16;
