// PHASE 11UX v2 — Channel Hub: suggested channels.
// Renders below the live channel list when the recipe's starter emits
// suggested channels for the active room. Satisfies core contract:
//
//   "Suggested channels are first-class: the recipe emits a list ...
//    the consumer chooses how to render them." (core spec §2.1)
//
// Compiler already emits these in manifest.recipe.starterStructure
// and channelListBlock passes them through `data.suggestedChannels`.
// Owner tap → CREATE_CHANNEL_FROM_SUGGESTED (handled by the new
// channel-CRUD route once Cluster B lands; until then the intent is
// captured locally with an honest fallback toast).
import { useState } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const KIND_GLYPH = {
  text:           "#",
  announcements:  "⌁",
  rules:          "§",
  media:          "◇",
};

export default function SuggestedChannelsBlock({ suggestedChannels, chatroomSlug, isOwner }) {
  const { emitIntent, recipeState } = useVerse();
  const [dismissed, setDismissed] = useState(() => new Set());
  const [expanded, setExpanded] = useState(false);

  // PHASE 11UX Phase 3 — Persisted dismissals from recipeState are
  // merged with the session-local set so a suggestion stays hidden
  // across reloads, not just within the current tab.
  const persistedDismissed = Array.isArray(recipeState?.dismissed_suggestions)
    ? new Set(recipeState.dismissed_suggestions.map((d) => String(d.suggestion_slug || "").toLowerCase()))
    : new Set();
  const list = Array.isArray(suggestedChannels) ? suggestedChannels : [];
  const visible = list.filter((s) => {
    if (!s || !s.slug) return false;
    const slugLower = String(s.slug).toLowerCase();
    if (dismissed.has(s.slug)) return false;
    if (persistedDismissed.has(slugLower)) return false;
    return true;
  });

  if (!visible.length) return null;

  const onAccept = (suggested) => {
    if (!isOwner) {
      emitIntent({
        type: "REQUEST_CHANNEL_ACCESS",
        from: "SuggestedChannelsBlock",
        payload: { channelSlug: suggested.slug, chatroomSlug },
      });
      return;
    }
    emitIntent({
      type: "CREATE_CHANNEL_FROM_SUGGESTED",
      from: "SuggestedChannelsBlock",
      payload: {
        chatroomSlug,
        suggested: {
          slug:   String(suggested.slug || ""),
          name:   String(suggested.name || suggested.slug || ""),
          kind:   String(suggested.kind || "text"),
          reason: String(suggested.reason || ""),
        },
      },
    });
  };

  const onDismiss = (suggested) => {
    if (!isOwner) return;
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(suggested.slug);
      return next;
    });
    emitIntent({
      type: "DISMISS_SUGGESTED_CHANNEL",
      from: "SuggestedChannelsBlock",
      payload: {
        chatroomSlug,
        // PHASE 11UX Phase 3 — verseNav reads suggestionSlug (or `slug`)
        // for the dismissal endpoint. Keep channelSlug for back-compat
        // with any existing intent listeners.
        suggestionSlug: suggested.slug,
        slug: suggested.slug,
        channelSlug: suggested.slug,
      },
    });
  };

  return (
    <div className="v-suggested-channels" data-role="suggested-channels">
      <button
        type="button"
        className="v-suggested-disclosure"
        aria-expanded={expanded ? "true" : "false"}
        onClick={() => setExpanded((value) => !value)}
      >
        Need ideas? See {visible.length} suggested channel{visible.length === 1 ? "" : "s"}.
      </button>
      {expanded ? <div className="v-suggested-channels-label">SUGGESTED</div> : null}
      {expanded && (
        <>
      {visible.map((suggested) => (
        <div
          key={suggested.slug}
          className="v-suggested-channel"
          data-role="suggested-channel"
        >
          <button
            type="button"
            className="v-suggested-channel-row"
            onClick={() => onAccept(suggested)}
            title={isOwner ? "Create this channel" : "Suggested channel"}
          >
            <span className="v-suggested-glyph" aria-hidden="true">
              {KIND_GLYPH[suggested.kind] || "+"}
            </span>
            <span className="v-suggested-name">
              {suggested.name || suggested.slug}
            </span>
            {suggested.reason && (
              <span className="v-suggested-reason" title={suggested.reason}>
                {suggested.reason}
              </span>
            )}
          </button>
          {isOwner && (
            <button
              type="button"
              className="v-suggested-dismiss"
              data-role="suggested-channel-dismiss"
              onClick={() => onDismiss(suggested)}
              title="Dismiss"
              aria-label={`Dismiss suggestion ${suggested.slug}`}
            >
              ×
            </button>
          )}
        </div>
      ))}
        </>
      )}
    </div>
  );
}
