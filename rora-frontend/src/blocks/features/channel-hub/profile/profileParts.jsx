import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
// Channel Hub Profile Overlay — presentation.
//
// PURE presentation. Every component here renders descriptors and emits
// intents. None of them asks what a permission is, and none of them can: the
// only authority shape they ever receive is a list of allowed field paths and a
// list of allowed action descriptors.
//
// Composition rules that are load-bearing, not decorative:
//   * absent is absent — a member with no banner, no avatar, no bio and no
//     music still produces a complete, composed profile. No placeholders, no
//     "no bio yet", no dashed CTA aimed at another viewer.
//   * withheld is NOT absent — it says so once, in a word, without a reason.
//   * every state carries a WORD, never colour alone.

import { useId, useLayoutEffect, useRef, useState } from "react";
import { AVAILABILITY, RELATIONSHIP, paintToCss } from "./profileContract.js";

// ── Small shared bits ──────────────────────────────────────────────────────

export function MonoStamp({ children, tone = "faint" }) {
  return <span className="chp-stamp" data-tone={tone}>{children}</span>;
}

/** Every status in this surface is a WORD first; colour is only reinforcement. */
export function StatusStrip({ word, text, tone = "neutral", role = "status" }) {
  return (
    <p className="chp-strip" data-tone={tone} role={role}>
      <span className="chp-strip-word">{word}</span>
      <span className="chp-strip-text">{text}</span>
    </p>
  );
}

function initialOf(name) {
  const trimmed = String(name || "").trim();
  return trimmed ? Array.from(trimmed)[0].toUpperCase() : "·";
}

// ── Canvas ─────────────────────────────────────────────────────────────────

/**
 * The member's paint, and the fixed legibility scrim over it. The paint is the
 * ONLY member-editable visual treatment: chrome, type, spacing, radius, focus
 * and action colours all continue to inherit the recipe regardless of what is
 * painted here.
 */
export function ProfileCanvasLayer({ paint }) {
  const css = paintToCss(paint);
  return (
    <div className="chp-canvas" aria-hidden="true">
      {css ? <div className="chp-canvas-paint" style={{ background: css }} /> : null}
      <div className="chp-canvas-scrim" />
    </div>
  );
}

// ── Banner ─────────────────────────────────────────────────────────────────

export function ProfileBannerBand({ availability, descriptor, children }) {
  const focal = descriptor?.focalPoint;
  return (
    <div className="chp-banner" data-availability={availability}>
      {availability === AVAILABILITY.AVAILABLE && descriptor ? (
        <ProtectedImage
          className="chp-banner-img"
          src={descriptor.src}
          alt=""
          decoding="async"
          loading="eager"
          style={focal ? { objectPosition: `${focal.x * 100}% ${focal.y * 100}%` } : undefined}
        />
      ) : (
        // An empty band is a complete state, not a gap to apologise for.
        <div className="chp-banner-empty" />
      )}
      {/* The dissolve into the canvas below. It is a sibling rather than a
          filter on the image so the banner's own contrast is untouched where it
          is actually read — the top two thirds — and only the seam is softened.
          Identity text sits below the band on its own scrimmed canvas, so this
          never becomes the thing holding a contrast ratio up. */}
      <div className="chp-banner-fade" aria-hidden="true" />
      {availability === AVAILABILITY.UNAVAILABLE ? (
        <p className="chp-banner-withheld"><span>WITHHELD</span></p>
      ) : null}
      {children}
    </div>
  );
}

// ── Identity ───────────────────────────────────────────────────────────────

export function ProfileAvatar({ availability, descriptor, name, presence }) {
  const focal = descriptor?.focalPoint;
  return (
    <div className="chp-avatar" data-availability={availability}>
      {availability === AVAILABILITY.AVAILABLE && descriptor ? (
        <ProtectedImage
          className="chp-avatar-img"
          src={descriptor.src}
          alt=""
          decoding="async"
          style={focal ? { objectPosition: `${focal.x * 100}% ${focal.y * 100}%` } : undefined}
        />
      ) : (
        <span className="chp-avatar-letter" aria-hidden="true">{initialOf(name)}</span>
      )}
      {/* Presence is rendered ONLY for the one authoritative active state, and
          it carries a word for assistive tech — never colour alone. */}
      {presence === "active" ? (
        <span className="chp-presence" title="Active now">
          <span className="chp-sr">Active now</span>
        </span>
      ) : null}
    </div>
  );
}

const ROLE_LABEL = { owner: "Owner", moderator: "Moderator", member: "Member" };

/**
 * Role · self · presence · membership, as ONE quiet line of words.
 *
 * Three outlined pills competing beside a 34px serif name is what made this
 * read as an account inspector. Every fact those pills carried is still here
 * and still a WORD — nothing is reduced to colour, and nothing is dropped —
 * they simply stop shouting at each other. Restricted keeps its own tone
 * because it is the one item that changes what the viewer can expect to see.
 */
export function ProfileMetaLine({ view }) {
  const { membership, viewer } = view;
  const facts = [];
  if (membership.displayRole) {
    facts.push({ key: "role", text: ROLE_LABEL[membership.displayRole], tone: membership.displayRole });
  }
  if (viewer.relationship === RELATIONSHIP.SELF) facts.push({ key: "you", text: "You", tone: "you" });
  if (membership.presence === "active") facts.push({ key: "presence", text: "Active now", tone: "presence" });
  if (membership.membershipState === "restricted") {
    facts.push({ key: "restricted", text: "Restricted", tone: "restricted" });
  }
  if (facts.length === 0) return null;

  return (
    <p className="chp-meta">
      {facts.map((fact, index) => (
        <span key={fact.key}>
          {index > 0 ? <span className="chp-meta-sep" aria-hidden="true">·</span> : null}
          <span className="chp-meta-fact" data-tone={fact.tone}>{fact.text}</span>
        </span>
      ))}
    </p>
  );
}

export function ProfileIdentityBlock({ view, headingId }) {
  const { identity, membership } = view;
  return (
    <header className="chp-identity">
      <ProfileAvatar
        availability={identity.avatarAvailability}
        descriptor={identity.avatarDescriptor}
        name={identity.displayName}
        presence={membership.presence}
      />
      <div className="chp-identity-text">
        {/* The display name is the dialog's accessible label. Nothing else
            claims that role anywhere in this surface. */}
        <h2 className="chp-name" id={headingId}>{identity.displayName}</h2>
        {identity.publicIdentifier ? (
          <p className="chp-identifier">{identity.publicIdentifier}</p>
        ) : null}
        <ProfileMetaLine view={view} />
      </div>
    </header>
  );
}

// ── Voice (biography) ──────────────────────────────────────────────────────

/**
 * Clamps at five lines with an in-place expand. The control appears only when
 * the text actually overflows, measured after layout — never guessed from a
 * character count, which would be wrong at every viewport.
 */
export function ProfileVoice({ bio, availability }) {
  const bodyRef = useRef(null);
  const [overflowing, setOverflowing] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const node = bodyRef.current;
    if (!node || expanded) return;
    setOverflowing(node.scrollHeight - node.clientHeight > 2);
  }, [bio, expanded]);

  if (availability === AVAILABILITY.UNAVAILABLE) {
    return (
      <section className="chp-voice">
        <h3 className="chp-section-label">About</h3>
        <StatusStrip word="WITHHELD" text="This biography isn't shown." tone="caution" />
      </section>
    );
  }
  // Absent is absent: no section, no placeholder, no prompt.
  if (!bio) return null;

  return (
    <section className="chp-voice">
      <h3 className="chp-section-label">About</h3>
      <p ref={bodyRef} className="chp-bio" data-expanded={expanded ? "true" : "false"}>{bio}</p>
      {overflowing && !expanded ? (
        <button type="button" className="chp-inline-btn" onClick={() => setExpanded(true)}>
          Read more
        </button>
      ) : null}
      {expanded ? (
        <button type="button" className="chp-inline-btn" onClick={() => setExpanded(false)}>
          Show less
        </button>
      ) : null}
    </section>
  );
}

// ── Membership facts ───────────────────────────────────────────────────────

function formatJoined(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "long" });
}

/**
 * The former `LEDGER`.
 *
 * What it used to be: a heading naming an internal concept, wrapping a boxed
 * three-row table, one of whose rows said `Identity scope · This Verse only` —
 * a sentence about how the system is built, addressed to nobody who was reading
 * it. The two facts a member actually wants from this region are when someone
 * joined and whether they still fully belong here.
 *
 * `Active` is not stated: it is the unremarkable case, and a line that says
 * nothing is a line that pushes the real content further down. Restricted and
 * removed DO say so, because those change what the rest of the surface means.
 * A profile with neither fact renders nothing at all rather than an empty box.
 */
export function ProfileFacts({ view }) {
  const joined = formatJoined(view.membership.joinedAt);
  const state = view.membership.membershipState;
  const facts = [];
  if (joined) facts.push({ key: "joined", text: `Member since ${joined}` });
  if (state === "restricted") {
    facts.push({ key: "state", text: "Limited membership in this Verse", tone: "caution" });
  }
  if (state === "removed") {
    facts.push({ key: "state", text: "No longer a member of this Verse", tone: "caution" });
  }
  if (facts.length === 0) return null;

  return (
    <section className="chp-facts">
      <ul className="chp-facts-list">
        {facts.map((fact) => (
          <li key={fact.key} className="chp-fact" data-tone={fact.tone || "neutral"}>{fact.text}</li>
        ))}
      </ul>
    </section>
  );
}

// ── Music ──────────────────────────────────────────────────────────────────

export function ProfileMusicPanel({ music, availability }) {
  if (availability === AVAILABILITY.UNAVAILABLE) {
    return (
      <aside className="chp-music">
        <h3 className="chp-section-label">Listening to</h3>
        <StatusStrip word="WITHHELD" text="This section isn't shown." tone="caution" />
      </aside>
    );
  }
  if (!music) return null;

  return (
    <aside className="chp-music">
      <h3 className="chp-section-label">Listening to</h3>
      {music.note ? <p className="chp-music-note">{music.note}</p> : null}
      {music.favoriteArtists?.length ? (
        <ol className="chp-music-artists">
          {music.favoriteArtists.map((artist, index) => (
            <li key={`${artist}-${index}`}>
              <span className="chp-ordinal">{String(index + 1).padStart(2, "0")}</span>
              <span className="chp-music-artist">{artist}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {music.favoriteGenres?.length ? (
        <ul className="chp-music-shelves">
          {music.favoriteGenres.map((genre, index) => (
            <li key={`${genre}-${index}`} className="chp-shelf">{genre}</li>
          ))}
        </ul>
      ) : null}
    </aside>
  );
}

// ── Action rail ────────────────────────────────────────────────────────────

/**
 * One button per SERVER-supplied descriptor. The client never invents an
 * action, never invents a label, and renders nothing at all when the list is
 * empty — no ghosts, no disabled optimism.
 */
export function ProfileActionRail({ actions, identifier, pendingActionId, onAction }) {
  return (
    <footer className="chp-rail">
      <div className="chp-rail-actions">
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            className="chp-btn"
            data-severity={action.severity}
            data-action={action.id}
            disabled={pendingActionId != null}
            aria-busy={pendingActionId === action.id ? "true" : undefined}
            onClick={() => onAction?.(action)}
          >
            {pendingActionId === action.id ? "Working…" : action.label}
          </button>
        ))}
      </div>
      {identifier ? <p className="chp-rail-coord">{identifier}</p> : null}
    </footer>
  );
}

// ── System states ──────────────────────────────────────────────────────────

export function ProfileSkeleton() {
  return (
    <div className="chp-skeleton" aria-hidden="true">
      <div className="chp-skeleton-banner" />
      <div className="chp-skeleton-avatar" />
      <div className="chp-skeleton-line" style={{ width: "48%" }} />
      <div className="chp-skeleton-line" style={{ width: "30%" }} />
      <div className="chp-skeleton-line" style={{ width: "88%" }} />
      <div className="chp-skeleton-line" style={{ width: "72%" }} />
    </div>
  );
}

export function ProfileTombstone({ headingId, notice }) {
  return (
    <div className="chp-tombstone">
      <h2 className="chp-name" id={headingId}>Profile unavailable</h2>
      <p className="chp-tombstone-body">
        {notice?.text || "This member is no longer part of this Verse."}
      </p>
      <MonoStamp>{notice?.word || "UNAVAILABLE"}</MonoStamp>
    </div>
  );
}

/** Confirmation for every elevated and destructive action. Names the member
 *  and the effect; never merged with the profile's own edit path. */
export function ProfileConfirm({ action, memberName, onConfirm, onCancel }) {
  const titleId = useId();
  return (
    <div className="chp-confirm" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <h3 className="chp-confirm-title" id={titleId}>{action.label}</h3>
      <p className="chp-confirm-body">
        This will <strong>{action.label.toLowerCase()}</strong> for <strong>{memberName}</strong> in this Verse.
      </p>
      <div className="chp-confirm-actions">
        <button type="button" className="chp-btn" data-severity="neutral" onClick={onCancel}>Cancel</button>
        <button type="button" className="chp-btn" data-severity={action.severity} onClick={onConfirm} autoFocus>
          {action.label}
        </button>
      </div>
    </div>
  );
}
