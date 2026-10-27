// Switchboard channel data-shape requirements.
//
// This is presentation-side minimum enforcement only. Server authority still
// owns target/write permission and attachment verification. The five canonical
// Channel Hub kinds currently resolve to two send shapes: media requires an
// image; the remaining authored channel kinds require text.

export function channelComposerRequirement(kind) {
  const normalized = String(kind || "").trim().toLowerCase();
  if (normalized === "media") {
    return {
      key: "image",
      accept: "image/jpeg,image/png,image/webp,image/gif",
      hint: "Media channels require an image with every message.",
    };
  }
  // Canonical non-media kinds — and unknown legacy/custom kinds — are
  // text-first. This fails closed against attachment-only sends when an older
  // stored channel kind reaches the presentation.
  return {
    key: "text",
    accept: "image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain",
    hint: "Write a message before sending.",
  };
}

export function channelComposerRequirementMet({ kind, draftText, attachment, attachments } = {}) {
  const requirement = channelComposerRequirement(kind);
  // A media channel's message is all images, however many it carries.
  const list = Array.isArray(attachments) && attachments.length ? attachments : attachment ? [attachment] : [];
  if (requirement.key === "image") return list.length > 0 && list.every((item) => item?.mediaClass === "image");
  return String(draftText || "").trim().length > 0;
}
