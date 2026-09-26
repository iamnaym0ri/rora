import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
// Channel Hub Switchboard — small presentation primitives (Phase 4A-R3A).
//
// ISOLATED. Pure presentation. Uses the repository icon system (lucide-react);
// no emoji as a control glyph.
//
// Avatars: an `AvatarTile` renders a real picture ONLY when its consumer hands
// it a descriptor that the context contract already validated — same-origin
// authenticated rendition gate or an already policy-filtered historical URL.
// This component never builds a source, never reads a raw field, and never
// retries: it either paints what it was given or it paints initials. Every
// other case — absent, withheld, denied, moderated, malformed, or a decode that
// simply failed — resolves to the same deterministic initials, so the viewer
// can never tell which of those it was.

import { useState } from "react";
import {
  Hash,
  Megaphone,
  Image as ImageIcon,
  PenLine,
  StickyNote,
  Lock,
  ShieldCheck,
  Crown,
  Circle,
} from "lucide-react";

// Deterministic initials from a bounded display name (max 2 glyphs).
function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "·";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Stable hue index (0..5) from a name — for tint variety without real media.
function hueIndex(name) {
  let h = 0;
  const s = String(name || "");
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 6;
}

// The identity of the picture, NOT its location. Two members can share a
// source string across a re-render; what must reset the failure latch is a
// genuinely different picture, which is exactly what the stable identity pair
// expresses.
function avatarKeyOf(avatar) {
  const identity = avatar?.resourceId || avatar?.mediaRef;
  const rendition = avatar?.renditionKey || avatar?.rendition;
  if (!identity || !rendition) return null;
  return `${identity}:${rendition}`;
}

export function AvatarTile({ name, size = "sm", role = null, avatar = null }) {
  const key = avatarKeyOf(avatar);
  // The failure latch is compared during render rather than reset by an effect.
  // A stale key is harmless — it can only ever suppress the exact picture that
  // failed — so a NEW avatar is owed its attempt automatically, and the same
  // failed one is never owed a retry. An effect here would cost an extra render
  // pass per tile per mount, which the R6B remount stress proof counts.
  const [failedKey, setFailedKey] = useState(null);
  const showImage = !!(key && failedKey !== key);
  const focal = avatar?.focalPoint;

  return (
    <span
      className={`sbw-avatar sbw-avatar-${size}`}
      data-hue={hueIndex(name)}
      data-picture={showImage ? "true" : "false"}
      aria-hidden="true"
    >
      {showImage ? (
        <ProtectedImage
          className="sbw-avatar-img"
          src={avatar.src}
          alt=""
          decoding="async"
          loading="lazy"
          draggable="false"
          style={focal ? { objectPosition: `${focal.x * 100}% ${focal.y * 100}%` } : undefined}
          onError={() => setFailedKey(key)}
        />
      ) : (
        <span className="sbw-avatar-glyph">{initials(name)}</span>
      )}
      {role === "owner" && <Crown className="sbw-avatar-role sbw-avatar-role-owner" size={11} strokeWidth={2.4} />}
      {role === "moderator" && <ShieldCheck className="sbw-avatar-role sbw-avatar-role-mod" size={11} strokeWidth={2.4} />}
    </span>
  );
}

// A bounded row of active-presence minis + a "here now" count. Membership is
// NEVER rendered here — only real active presence supplied by the envelope.
export function PresenceMinis({ members = [], activeCount = 0, max = 4 }) {
  const shown = Array.isArray(members) ? members.slice(0, max) : [];
  const overflow = Math.max(0, activeCount - shown.length);
  if (activeCount <= 0) return null;
  return (
    <span className="sbw-presence" title={`${activeCount} here now`}>
      <span className="sbw-presence-dot" aria-hidden="true">
        <Circle size={7} strokeWidth={0} className="sbw-presence-live" />
      </span>
      <span className="sbw-presence-minis" aria-hidden="true">
        {shown.map((m) => (
          <span key={m.subaccountId} className="sbw-presence-mini" data-hue={hueIndex(m.displayName)}>
            {initials(m.displayName)}
          </span>
        ))}
        {overflow > 0 && <span className="sbw-presence-mini sbw-presence-more">+{overflow}</span>}
      </span>
      <span className="sbw-presence-count">{activeCount} here</span>
    </span>
  );
}

// Unread ember: shape (dot) + count text, never color alone (VR-14).
export function UnreadEmber({ count, formatted }) {
  if (!count || count <= 0) return null;
  return (
    <span className="sbw-ember-badge" title={`${count} unread`}>
      <span className="sbw-ember-dot" aria-hidden="true" />
      <span className="sbw-ember-count">{formatted}</span>
    </span>
  );
}

const KIND_ICON = {
  announcement: Megaphone,
  media: ImageIcon,
  contribution: PenLine,
  notes: StickyNote,
  talk: Hash,
};

export function KindGlyph({ kind, locked = false, size = 15 }) {
  const Ico = locked ? Lock : KIND_ICON[kind] || Hash;
  return <Ico className="sbw-kind-glyph" size={size} strokeWidth={2} aria-hidden="true" />;
}

// Policy chip: a tracked mono signage tag stating a real system fact.
export function PolicyChip({ readPolicy, postingLabel }) {
  const policy = readPolicy && readPolicy !== "members" ? readPolicy : null;
  if (!policy && !postingLabel) return null;
  return (
    <span className="sbw-policychip">
      {policy && <span className="sbw-policychip-read">{policy}</span>}
      {postingLabel && <span className="sbw-policychip-post">{postingLabel}</span>}
    </span>
  );
}

// A tracked mono wayfinding label (signage). Decorative-free: real facts only.
export function MonoTag({ children, tone = "mute", className = "" }) {
  return <span className={`sbw-mono sbw-mono-${tone} ${className}`.trim()}>{children}</span>;
}
