// PHASE 11UX v2 — Channel Hub: restricted composer.
// Reusable block per core spec §2.2 contract #4: when a user cannot post,
// the composer is REPLACED (not greyed-out) by a strip carrying:
//   - a one-sentence plain-language reason
//   - at least one secondary action (request access / react / read rules / jump)
//
// Props match the recipe core spec: `(reason, primaryAction, secondaryAction)`.
// A Verse on a different skin can replace this block while keeping the
// (reason, action) contract.
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const DEFAULT_GLYPHS = {
  announcements: "⌁",
  "members-only": "▣",
  "owner-only":   "▣",
  "read-only":    "▣",
  "mod-only":     "▣",
  "no-access":    "▣",
  "rules":        "§",
  "media-only":   "◇",
  "text-only":    "◇",
};

const FALLBACK_REASONS = {
  announcements: "Announcements channel — only owners post here.",
  "owner-only":  "Owner-only channel.",
  "mod-only":    "Moderator-only channel.",
  "members-only": "Members-only channel.",
  "read-only":   "Read-only channel.",
  "no-access":   "You don't have access to post here.",
  "rules":       "Rules channel — read only.",
  "media-only":  "This channel takes images & links only.",
  "text-only":   "This channel takes text only.",
  generic:       "You can't post here.",
};

const DEFAULT_PRIMARY = {
  announcements: { label: "React ✶",        intent: "OPEN_REACTION_PICKER", payload: {} },
  "owner-only":  { label: "Request access",  intent: "REQUEST_CHANNEL_ACCESS", payload: {} },
  "mod-only":    { label: "Request access",  intent: "REQUEST_CHANNEL_ACCESS", payload: {} },
  "members-only": { label: "Request access", intent: "REQUEST_CHANNEL_ACCESS", payload: {} },
  "read-only":   { label: "Read the rules",  intent: "JUMP_TO_RULES",          payload: {} },
  "no-access":   { label: "Request access",  intent: "REQUEST_CHANNEL_ACCESS", payload: {} },
  "rules":       { label: "Got it",          intent: "DISMISS_RESTRICTION",    payload: {} },
  generic:       { label: "Read the rules",  intent: "JUMP_TO_RULES",          payload: {} },
};

const DEFAULT_SECONDARY = {
  announcements: { label: "Jump to #general", intent: "JUMP_TO_CHANNEL", payload: { channelSlug: "general" } },
  "owner-only":  { label: "Read the rules",   intent: "JUMP_TO_RULES",   payload: {} },
  "mod-only":    { label: "Read the rules",   intent: "JUMP_TO_RULES",   payload: {} },
  "members-only": { label: "Read the rules",  intent: "JUMP_TO_RULES",   payload: {} },
  "read-only":   { label: "Jump to #general", intent: "JUMP_TO_CHANNEL", payload: { channelSlug: "general" } },
  "no-access":   { label: "Jump to #general", intent: "JUMP_TO_CHANNEL", payload: { channelSlug: "general" } },
};

export default function RestrictedComposerBlock(props) {
  const { emitIntent } = useVerse();
  const reasonCode = props.reasonCode || props.restriction || "generic";
  const reason = props.reason || FALLBACK_REASONS[reasonCode] || FALLBACK_REASONS.generic;
  const glyph = props.glyph || DEFAULT_GLYPHS[reasonCode] || "▣";
  const primary = props.primaryAction || DEFAULT_PRIMARY[reasonCode] || DEFAULT_PRIMARY.generic;
  const secondary = props.secondaryAction || DEFAULT_SECONDARY[reasonCode] || null;
  const ironRed = reasonCode === "owner-only"
    || reasonCode === "mod-only"
    || reasonCode === "no-access"
    || reasonCode === "members-only";

  const fire = (action) => {
    if (!action || !action.intent) return;
    emitIntent({ type: action.intent, from: "RestrictedComposerBlock", payload: action.payload || {} });
  };

  return (
    <div
      className={`v-restricted-composer ${ironRed ? "is-iron-red" : "is-neutral"}`}
      data-role="restricted-composer"
      data-reason-code={reasonCode}
    >
      <span className="v-restricted-glyph" aria-hidden="true">{glyph}</span>
      <span className="v-restricted-reason" data-role="restricted-reason">{reason}</span>
      <span className="v-restricted-spacer" />
      {primary && (
        <button
          type="button"
          className="v-restricted-action primary"
          data-role="restricted-primary-action"
          onClick={() => fire(primary)}
        >
          {primary.label}
        </button>
      )}
      {secondary && (
        <button
          type="button"
          className="v-restricted-action secondary"
          data-role="restricted-secondary-action"
          onClick={() => fire(secondary)}
        >
          {secondary.label}
        </button>
      )}
    </div>
  );
}
