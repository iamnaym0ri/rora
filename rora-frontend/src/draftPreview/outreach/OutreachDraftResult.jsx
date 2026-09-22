// The result of an outreach draft build: the one preview link, ready to copy.
//
// The raw token leaves the server exactly once, in the build response. The
// operator panel can copy the same link again later from its sealed copy.

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { absolutePreviewUrl, formatDraftDate } from "./outreachApi.js";

export default function OutreachDraftResult({ draft, onOpenDrafts, onDone }) {
  const [copied, setCopied] = useState(false);
  const url = absolutePreviewUrl(draft?.previewPath);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="vg-result od-result" data-testid="outreach-draft-result">
      <div className="vg-resultHero">
        <span className="vg-resultStatus">
          <span aria-hidden="true"><Check size={13} /></span>
          Draft ready
        </span>
        <h2>{draft?.communityName}</h2>
        <p className="vg-resultShape">
          A <strong>{draft?.recipeLabel}</strong> draft, invite-only and hidden everywhere on
          Rora. Its preview link works until <strong>{formatDraftDate(draft?.expiresAt)}</strong>.
        </p>
      </div>

      <section className="od-linkBox" aria-label="Preview link">
        <span className="vg-label">Preview link</span>
        <div className="od-linkRow">
          <input className="od-linkInput" type="text" readOnly value={url} onFocus={(event) => event.target.select()} />
          <button type="button" className="vg-primary od-copy" onClick={copy}>
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="vg-hint">
          Anyone with this link can view the draft, signed out, until it expires. Send it by
          hand. You can copy it again from Outreach drafts.
        </p>
        <a className="od-openLink" href={draft?.previewPath} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} /> Open the preview
        </a>
      </section>

      <div className="vg-resultActions">
        <button type="button" className="vg-primary" onClick={onDone}>Done</button>
        {onOpenDrafts ? (
          <button type="button" className="vg-rerollButton" onClick={onOpenDrafts}>View outreach drafts</button>
        ) : null}
      </div>
    </div>
  );
}
