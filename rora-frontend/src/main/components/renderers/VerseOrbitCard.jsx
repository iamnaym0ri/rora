import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
// The orbit card — one Verse, seen from outside it.
//
// WHY THERE IS ONLY ONE OF THESE NOW. The five cards used to come from a
// registry keyed on the verse TEMPLATE: an Aesthetics card carried follower and
// following counts, a generic card carried a name and a handle, a "minimal"
// card carried an initial in a circle, and a Verse whose subaccount had no
// profile row got the last of those. Read one at a time each was defensible.
// Read five at a time — which is the only way the Overview is ever read — they
// were five different answers to one question, and nothing on any two of them
// lined up.
//
// So a card says the same six things about every Verse, always:
//
//   the Verse's picture · the Verse's name · who YOU are there (avatar, name,
//   handle) · how many members it has · how much of its own content it holds
//
// The last of those is the recipe's word for it — an archive counts Works, a
// room network counts Channels, a feed counts Posts — which is why it arrives
// pre-labelled on `payload.headline.content` rather than being guessed here.
//
// The two numbers are omitted individually when the payload could not measure
// them. That is the one thing allowed to differ between two cards, because the
// alternative is printing a zero nobody counted.

import { Pin, Star, Radio } from "lucide-react";
import FoundingBadge from "../../../components/FoundingBadge.jsx";
import { foundingAtOf } from "../../../components/foundingMarker.js";

import { UsernameWithBadge } from "../../../components/BackerBadge.jsx";
import { verseHeroStyle } from "../../utils/verseHeroStyle.js";
import {
  verseCardIdentity,
  verseCardStats,
  verseNameOf,
  verseTitlePresentation,
} from "../../utils/verseCardData.js";

export default function VerseOrbitCard({
  slot,
  payload = null,
  user = null,
  inheritedAvatar = "",
  selected = false,
  empty = false,
  onClick,
}) {
  if (empty || !slot) {
    return (
      <button type="button" className="main-orbit-card is-empty" onClick={onClick}>
        <span className="main-orbit-card-empty-title">Empty slot</span>
        <span className="main-orbit-card-empty-hint">Assign one in Edit Slots</span>
      </button>
    );
  }

  const verseName = verseNameOf(slot, payload);
  const titlePresentation = verseTitlePresentation({ slot, payload });
  const identity = verseCardIdentity({ slot, payload, user, inheritedAvatar });
  const stats = verseCardStats(payload);
  const dormant = slot?.state === "deactivated" || payload?.viewer?.standing === "dormant";

  return (
    <button
      type="button"
      className={`main-orbit-card${selected ? " is-selected" : ""}${dormant ? " is-offline" : ""}`}
      style={verseHeroStyle(payload?.identity, {
        scrim: 0.72,
        // Orbit slots are the Verse's compact POSTER: its hero or the shared
        // neutral bed. The full-page background belongs to the surrounding
        // Verse and must not silently replace a missing poster here.
        fallbackToBackground: false,
      })}
      data-verse-id={slot?.verseId || ""}
      data-role-key={payload?.viewer?.role || ""}
      onClick={() => onClick?.(slot)}
    >
      <span className="main-orbit-card-veil" aria-hidden="true" />

      <span className="main-orbit-card-head">
        <span
          className={`main-orbit-card-name ${titlePresentation.className}`}
          style={titlePresentation.style}
        >
          {verseName}
        </span>
        <FoundingBadge foundingAt={foundingAtOf(slot, slot?.verse)} variant="mark" />
        <span className="main-orbit-card-flags" aria-hidden="true">
          {slot?.isDefault ? <Star size={12} /> : null}
          {slot?.isPinned ? <Pin size={12} /> : null}
          {dormant ? <Radio size={12} /> : null}
        </span>
      </span>

      <span className="main-orbit-card-who">
        <ProtectedImage src={identity.avatarUrl} alt="" className="main-orbit-card-avatar" />
        <span className="main-orbit-card-who-copy">
          <strong>{identity.displayName}</strong>
          <span className="main-orbit-card-handle">
            <UsernameWithBadge
              username={identity.username || "subaccount"}
              badgeState={slot}
              badgeSize={17}
              badgeBodyScale={1.06}
            />
          </span>
        </span>
      </span>

      {stats.length > 0 ? (
        <span className="main-orbit-card-stats">
          {stats.map((stat) => (
            <span key={stat.key} className="main-orbit-card-stat" data-stat={stat.key}>
              <span className="main-orbit-card-stat-label">{stat.label}</span>
              <strong>{stat.value}</strong>
            </span>
          ))}
        </span>
      ) : null}
    </button>
  );
}
