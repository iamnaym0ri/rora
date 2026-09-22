// The disclosure banner. Always at the top, never dismissible: the recipient
// must be able to tell at a glance that Rora prepared this space and that the
// community has neither created nor endorsed it.

import { formatPreviewExpiry } from "./draftPreviewModel.js";

export default function DraftPreviewBanner({ draft }) {
  const name = String(draft?.communityName || "").trim() || "this community";
  const expiry = formatPreviewExpiry(draft?.expiresAt);
  return (
    <header className="dp-banner" data-role="draft-preview-banner" aria-label="About this preview">
      <span className="dp-banner-mark" aria-hidden="true">
        <span className="dp-wordmark">RORA</span>
        <span className="dp-pill">Preview</span>
      </span>
      <p className="dp-banner-text">
        Prepared by Rora as a preview for <b>{name}</b>. {name} hasn&apos;t created or endorsed this space.
        {expiry ? <> This preview expires on <b>{expiry}</b>.</> : null}
      </p>
    </header>
  );
}
