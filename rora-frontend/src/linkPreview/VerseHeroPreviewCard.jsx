// Release 2.2.19n (owner, 20 Nov: N23): a Verse link's preview picture, and an invite's. "that whole box should show the
// hero image and overlayed on the bottom left is the verse name, simple enough for a link". The hero fills the frame
// (object-fit cover; pure black without one, or if it fails to load) and the Verse's name, in its own type, sits on its
// bottom left over a soft shade. The server adds the Rora logo top right (no container, 2.2.19n S9).
import { useState } from "react";
import NativeVerseTitle from "../main/feed/NativeVerseTitle.jsx";
import { verseDisplayName, verseDisplayPacket } from "../main/utils/verseDisplay.js";

// A long name is drawn smaller rather than cut short.
function verseNameScale(text) {
  const length = Array.from(String(text || "")).length;
  if (length > 28) return 0.62;
  if (length > 18) return 0.78;
  return 1;
}

export default function VerseHeroPreviewCard({ model = {}, width, height }) {
  const picture = String(model.heroImageUrl || model.backgroundImageUrl || "").trim();
  const [failed, setFailed] = useState(false);
  const showPicture = Boolean(picture) && !failed;
  const name = verseDisplayName(model) || String(model.name || "").trim();
  const unit = Math.min(width, height) / 100;
  return (
    <div
      className={`rora-link-preview-verse${showPicture ? " has-picture" : ""}`}
      style={{ "--pv-unit": `${unit}px`, "--pv-name-scale": verseNameScale(name) }}
      data-role="link-preview-verse"
    >
      {showPicture ? (
        <img
          className="rora-link-preview-verse-hero"
          src={picture}
          alt=""
          style={{ objectPosition: model.heroImagePosition || model.backgroundImagePosition || "50% 50%" }}
          onError={() => setFailed(true)}
        />
      ) : null}
      <NativeVerseTitle as="strong" className="rora-link-preview-verse-name" packet={verseDisplayPacket(model)}>
        {name}
      </NativeVerseTitle>
    </div>
  );
}
