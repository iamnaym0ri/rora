import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
// The Overview's one answer to: "What is this Verse, and what am I in it?"
//
// This is deliberately a MEMBERSHIP widget, not a miniature reproduction of
// the selected Verse. It presents three distinct kinds of information:
//
//   1. the Verse and what it contains;
//   2. the viewer's identity and standing inside it;
//   3. role-filtered operational signals supplied by the payload.
//
// Role gating remains entirely in the v2 membership payload. This component
// only changes presentation; it never decides which protected row is allowed
// to arrive and performs no network mutations itself.

import {
  Activity,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crown,
  DoorOpen,
  Eye,
  EyeOff,
  FileText,
  Globe2,
  Hash,
  LayoutGrid,
  Loader2,
  LockKeyhole,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Pin,
  PinOff,
  RefreshCcw,
  Shield,
  ShieldAlert,
  Star,
  UserPlus,
  UserRound,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";

import { hasHeroImage, verseHeroStyle } from "../../utils/verseHeroStyle.js";
import { compactCount, verseFactRows, verseTitlePresentation } from "../../utils/verseCardData.js";

const ROLE_BADGE = {
  owner: { label: "Owner", Icon: Crown },
  mod: { label: "Moderator", Icon: Shield },
  member: { label: "Member", Icon: UserRound },
};

const ATTENTION_ICON = {
  "moderation-queue": ShieldAlert,
  "access-requests": UserPlus,
  "setup-incomplete": Bell,
};

const FACT_ICON = {
  members: Users,
  posts: FileText,
  works: BookOpen,
  channels: Hash,
  rooms: LayoutGrid,
  topics: MessageSquare,
};

const CONTROL_ICON = {
  enter: DoorOpen,
  mute: VolumeX,
  unmute: Volume2,
  "set-default": Star,
  pin: Pin,
  unpin: PinOff,
  invite: UserPlus,
  deactivate: EyeOff,
  reactivate: RefreshCcw,
  leave: LogOut,
};

const OPERATION_DETAIL_KEYS = new Set([
  "new-members",
  "new-content",
  "reports-open",
  "access-pending",
]);

// Compatibility only for a frontend deployed just before the payload field.
// New payloads declare this list. Unknown self-recipes fail closed rather than
// inheriting somebody else's operational vocabulary.
const ROLLING_OWNER_SIGNAL_KEYS = Object.freeze({
  channel_hub: Object.freeze(["new-members", "reports-open", "access-pending"]),
  reader: Object.freeze(["new-members", "new-content", "reports-open"]),
  showcase_wall: Object.freeze(["new-members", "new-content", "reports-open"]),
});

const VISIBILITY_LABEL = {
  public: "Public",
  unlisted: "Unlisted",
  invite_only: "Invite only",
  private: "Private",
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T/;
const LEGACY_PREDEFINED_IDENTITY_METRICS = Object.freeze([
  "posts",
  "boards",
  "followers",
  "following",
]);

function formatDetail(value) {
  if (typeof value === "number") return compactCount(value) ?? String(value);
  const text = String(value ?? "");
  if (ISO_DATE.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    }
  }
  return text;
}

function isMeasuredZero(value) {
  if (value == null || value === "") return false;
  return Number.isFinite(Number(value)) && Number(value) === 0;
}

function identityStats({ sub, extras, allowedKeys }) {
  const allowed = new Set(Array.isArray(allowedKeys) ? allowedKeys : []);
  const rows = [];
  const push = (key, label, value) => {
    if (!allowed.has(key)) return;
    if (value == null) return;
    const text = compactCount(value);
    if (text == null) return;
    rows.push({ key, label, value: text, isZero: Number(value) === 0 });
  };
  push("posts", "Posts", extras?.posts);
  push("boards", "Boards", sub?.boards ?? extras?.boards);
  push("followers", "Followers", sub?.followers ?? extras?.followers);
  push("following", "Following", sub?.following ?? extras?.following);
  return rows;
}

function BackButton({ onBack, label }) {
  if (!onBack) return null;
  return (
    <button type="button" className="main-vmw-back" onClick={onBack} aria-label={label}>
      <ChevronLeft size={15} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

/** Read-only by construction: this navigates to context and resolves nothing. */
function AttentionRow({ row, onOpen }) {
  const Icon = ATTENTION_ICON[row.key] || Bell;
  return (
    <button
      type="button"
      className="main-vmw-attention"
      data-attention-key={row.key}
      onClick={() => onOpen?.(row)}
    >
      <span className="main-vmw-attention-icon" aria-hidden="true"><Icon size={16} /></span>
      <span className="main-vmw-attention-copy">
        <strong>{row.count}</strong>
        <span>{row.label}</span>
      </span>
      <span className="main-vmw-attention-go">
        Open in Verse
        <ChevronRight size={14} aria-hidden="true" />
      </span>
    </button>
  );
}

function ControlButton({ control, payload, busyControl, onControl }) {
  const Icon = CONTROL_ICON[control.key];
  return (
    <button
      type="button"
      className="main-vmw-control"
      data-control={control.key}
      data-tutorial-anchor={control.key === "invite" ? "overview-invite" : undefined}
      data-tone={control.destructive ? "danger" : control.primary ? "primary" : "neutral"}
      disabled={busyControl === control.key}
      onClick={() => onControl?.(control, payload)}
    >
      {busyControl === control.key ? (
        <Loader2 size={14} className="main-vmw-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={14} aria-hidden="true" />
      ) : null}
      <span>{control.label}</span>
    </button>
  );
}

function LoadingWidget({ onBack, backLabel }) {
  return (
    <article className="main-vmw is-loading" data-role="verse-membership-loading" aria-busy="true">
      <header className="main-vmw-hero is-neutral">
        <BackButton onBack={onBack} label={backLabel} />
        <div className="main-vmw-skeleton main-vmw-skeleton-title" />
        <div className="main-vmw-skeleton main-vmw-skeleton-chip" />
      </header>
      <div className="main-vmw-body">
        <div className="main-vmw-skeleton-facts" aria-hidden="true">
          <span /><span /><span />
        </div>
        <div className="main-vmw-content-grid" aria-hidden="true">
          <div className="main-vmw-skeleton-panel" />
          <div className="main-vmw-skeleton-panel" />
        </div>
      </div>
      <footer className="main-vmw-controls"><span className="main-vmw-skeleton main-vmw-skeleton-action" /></footer>
    </article>
  );
}

/**
 * Phone Overview's at-a-glance rendering of the selected membership.
 *
 * This intentionally reads the same `headline` / `facts` contract as the full
 * widget below. It must never manufacture a social-profile scoreboard: a
 * Reader contains Works, a Channel Hub contains Channels, and neither gains
 * Followers just because its selected member happens to have a profile.
 */
export function VerseMembershipPreview({
  payload,
  onOpenPanel,
  onEnterVerse,
  onMore,
}) {
  if (!payload) return null;

  const { identity = {}, viewer = {} } = payload;
  const roleKey = String(viewer.role || "member").toLowerCase();
  const role = ROLE_BADGE[roleKey] || ROLE_BADGE.member;
  const dormant = viewer.standing === "dormant";
  const pictured = hasHeroImage(identity);
  const facts = verseFactRows(payload).slice(0, 2);
  const visibility = VISIBILITY_LABEL[identity.visibility] || identity.visibility || "Verse access";
  const VisibilityIcon = identity.visibility === "public"
    ? Globe2
    : identity.visibility === "unlisted"
      ? EyeOff
      : LockKeyhole;
  const titlePresentation = verseTitlePresentation({ payload });

  return (
    <article
      className={`main-overview-mobile-primary is-membership-preview main-vmw-preview${pictured ? " has-hero" : " has-neutral-hero"}`}
      data-role="verse-membership-preview"
      data-verse-id={payload.verseId}
    >
      <header
        className={`main-vmw-preview-hero${pictured ? " has-art" : " is-neutral"}`}
        style={verseHeroStyle(identity, { scrim: 0.74 })}
      >
        <span className="main-vmw-preview-hero-scrim" aria-hidden="true" />
        {!pictured ? (
          <span className="main-vmw-preview-hero-mark" aria-hidden="true">
            {String(identity.name || "V").charAt(0).toUpperCase()}
          </span>
        ) : null}

        <div className="main-vmw-preview-topline">
          <span>Selected membership</span>
          <span className="main-vmw-preview-visibility">
            <VisibilityIcon size={11} aria-hidden="true" />{visibility}
          </span>
        </div>

        <div className="main-vmw-preview-copy">
          <span className="main-vmw-preview-kicker">
            {payload.recipeLabel || "Verse"}{payload.isPredefined ? " · Rora Verse" : ""}
          </span>
          <h3 className={titlePresentation.className} style={titlePresentation.style}>
            {identity.name || "Untitled Verse"}
          </h3>
        </div>

        <div className="main-vmw-preview-chips">
          <span className="main-vmw-role" data-role-key={roleKey}>
            <role.Icon size={12} aria-hidden="true" />
            {viewer.customRole || role.label}
          </span>
          {viewer.isDefault ? <span className="main-vmw-chip"><Star size={11} />Default</span> : null}
          {viewer.isPinned ? <span className="main-vmw-chip"><Pin size={11} />Pinned</span> : null}
          {dormant ? <span className="main-vmw-dormant">Dormant</span> : null}
        </div>
      </header>

      <section className="main-vmw-preview-glance" aria-label="Inside this Verse">
        <div className="main-vmw-preview-heading">
          <span className="main-vmw-preview-heading-icon" aria-hidden="true"><Activity size={15} /></span>
          <span>
            <strong>Inside this Verse</strong>
            <small>Live structure and content</small>
          </span>
        </div>
        {facts.length > 0 ? (
          <dl className="main-vmw-preview-facts">
            {facts.map((fact) => {
              const FactIcon = FACT_ICON[fact.key] || Activity;
              return (
                <div key={fact.key} className="main-vmw-preview-fact" data-fact-key={fact.key}>
                  <dd>{compactCount(fact.value) ?? fact.value}</dd>
                  <dt><FactIcon size={13} aria-hidden="true" />{fact.label}</dt>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="main-vmw-preview-unmeasured">Verse counts will appear when this Verse reports them.</p>
        )}
      </section>

      <footer className="main-vmw-preview-actions">
        <button type="button" className="main-overview-mobile-action is-primary" onClick={onOpenPanel}>Open panel</button>
        <button type="button" className="main-overview-mobile-action" onClick={onEnterVerse}>Enter verse</button>
        <button type="button" className="main-overview-mobile-action is-more" onClick={onMore} aria-label="Subaccount actions">
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}

export default function VerseMembershipWidget({
  payload,
  identityExtras = null,
  loading = false,
  busyControl = "",
  onControl,
  onOpenAttention,
  onBack = null,
  backLabel = "All subaccounts",
}) {
  if (!payload && loading) {
    return <LoadingWidget onBack={onBack} backLabel={backLabel} />;
  }

  if (!payload) {
    return <div className="main-vmw-empty">Pick a Verse to see your membership.</div>;
  }

  if (payload.available === false) {
    return (
      <article className="main-vmw is-unavailable" data-role="verse-membership-unavailable">
        <BackButton onBack={onBack} label={backLabel} />
        <div className="main-vmw-unavailable-icon" aria-hidden="true"><ShieldAlert size={22} /></div>
        <strong>Membership temporarily unavailable</strong>
        <p>This Verse could not be reached just now. It is still yours and will be checked again automatically.</p>
      </article>
    );
  }

  const { identity = {}, viewer = {}, details = [], attention = [], controls = [] } = payload;
  const facts = verseFactRows(payload);
  const roleKey = String(viewer.role || "member").toLowerCase();
  const role = ROLE_BADGE[roleKey] || ROLE_BADGE.member;
  const sub = viewer.subaccount;
  const dormant = viewer.standing === "dormant";
  const bio = payload.surfaces?.profile === false
    ? ""
    : (sub?.bio || identityExtras?.bio || "");
  // During a rolling backend deploy, a predefined Verse without the new
  // declaration keeps its legacy counters. A self-recipe without a declaration
  // fails closed and inherits no unrelated Aesthetic metrics.
  const identityMetricKeys = Array.isArray(payload.identityMetricKeys)
    ? payload.identityMetricKeys
    : payload.isPredefined
      ? LEGACY_PREDEFINED_IDENTITY_METRICS
      : [];
  const stats = identityStats({ sub, extras: identityExtras, allowedKeys: identityMetricKeys });
  const pictured = hasHeroImage(identity);
  const membershipDetails = details.filter((row) => !OPERATION_DETAIL_KEYS.has(row.key));
  const fallbackOwnerSignalKeys = payload.isPredefined
    ? ["new-members", "new-content", "reports-open"]
    : (ROLLING_OWNER_SIGNAL_KEYS[payload.recipeKey] || []);
  const ownerSignalKeys = new Set(Array.isArray(payload.ownerSignalKeys)
    ? payload.ownerSignalKeys
    : fallbackOwnerSignalKeys);
  const operationDetails = details.filter((row) => (
    OPERATION_DETAIL_KEYS.has(row.key) && ownerSignalKeys.has(row.key)
  ));
  const primaryControls = controls.filter((control) => control.primary);
  const relationshipControls = controls.filter((control) => !control.primary && !control.destructive);
  const destructiveControls = controls.filter((control) => control.destructive);
  const visibility = VISIBILITY_LABEL[identity.visibility] || identity.visibility || "Verse access";
  const VisibilityIcon = identity.visibility === "public"
    ? Globe2
    : identity.visibility === "unlisted"
      ? EyeOff
      : LockKeyhole;
  const titlePresentation = verseTitlePresentation({ payload });

  return (
    <article
      className={`main-vmw${pictured ? " has-hero" : " has-neutral-hero"}`}
      data-role="verse-membership-widget"
      data-verse-id={payload.verseId}
      style={{ "--main-vmw-accent": String(identity.accentColor || "#ffffff") }}
    >
      <header
        className={`main-vmw-hero${pictured ? " has-art" : " is-neutral"}`}
        style={verseHeroStyle(identity, { scrim: 0.74 })}
      >
        <div className="main-vmw-hero-scrim" aria-hidden="true" />
        {!pictured ? (
          <span className="main-vmw-hero-mark" aria-hidden="true">
            {String(identity.name || "V").charAt(0).toUpperCase()}
          </span>
        ) : null}
        <BackButton onBack={onBack} label={backLabel} />

        <div className="main-vmw-hero-topline">
          <span>Selected membership</span>
          <span className="main-vmw-visibility"><VisibilityIcon size={11} aria-hidden="true" />{visibility}</span>
        </div>

        <div className="main-vmw-hero-copy">
          <span className="main-vmw-kicker">
            {payload.recipeLabel}{payload.isPredefined ? " · Rora Verse" : ""}
          </span>
          <h3 className={titlePresentation.className} style={titlePresentation.style}>
            {identity.name || "Untitled Verse"}
          </h3>
          {identity.tagline ? <p className="main-vmw-tagline">{identity.tagline}</p> : null}
        </div>

        <div className="main-vmw-hero-chips">
          <span className="main-vmw-role" data-role-key={roleKey}>
            <role.Icon size={12} aria-hidden="true" />
            {viewer.customRole || role.label}
          </span>
          {viewer.isDefault ? <span className="main-vmw-chip"><Star size={11} />Default</span> : null}
          {viewer.isPinned ? <span className="main-vmw-chip"><Pin size={11} />Pinned</span> : null}
          {dormant ? <span className="main-vmw-dormant">Dormant</span> : null}
          {viewer.muted ? <span className="main-vmw-muted-chip">Muted</span> : null}
        </div>
      </header>

      <div className="main-vmw-body">
        {facts.length > 0 ? (
          <section className="main-vmw-glance" aria-labelledby={`vmw-glance-${payload.verseId}`}>
            <div className="main-vmw-section-heading">
              <span className="main-vmw-section-icon" aria-hidden="true"><Activity size={15} /></span>
              <span>
                <strong id={`vmw-glance-${payload.verseId}`}>Inside this Verse</strong>
                <small>Live structure and content</small>
              </span>
            </div>
            <dl className="main-vmw-facts">
              {facts.map((fact) => {
                const FactIcon = FACT_ICON[fact.key] || Activity;
                return (
                  <div key={fact.key} className="main-vmw-fact" data-fact-key={fact.key}>
                    <dt><FactIcon size={14} aria-hidden="true" />{fact.label}</dt>
                    <dd>{compactCount(fact.value) ?? fact.value}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        ) : null}

        {attention.length > 0 ? (
          <section className="main-vmw-attentions" aria-label="Waiting for you">
            {attention.map((row) => (
              <AttentionRow key={row.key} row={row} onOpen={onOpenAttention} />
            ))}
          </section>
        ) : null}

        <div
          className="main-vmw-content-grid"
          data-columns={sub && (membershipDetails.length > 0 || operationDetails.length > 0) ? "two" : "one"}
        >
          {sub ? (
            <section
              className="main-vmw-identity-block"
              data-public-face={sub.isPublicFace ? "true" : "false"}
              data-tutorial-anchor="subaccount-identity"
            >
              <div className="main-vmw-section-heading">
                <span className="main-vmw-section-icon" aria-hidden="true">
                  {sub.isPublicFace ? <Eye size={15} /> : <EyeOff size={15} />}
                </span>
                <span>
                  <strong>{sub.isPublicFace ? "Your Verse identity" : "Your membership identity"}</strong>
                  <small>{sub.isPublicFace ? "Visible when you participate" : "Not presented as a public profile"}</small>
                </span>
              </div>

              <div className="main-vmw-identity" data-has-identity={sub.hasIdentity ? "true" : "false"}>
                {sub.avatarUrl ? (
                  <ProtectedImage src={sub.avatarUrl} alt="" className="main-vmw-avatar" />
                ) : (
                  <span className="main-vmw-avatar is-fallback" aria-hidden="true">
                    {String(sub.displayName || sub.username || identity.name || "V").charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="main-vmw-identity-copy">
                  <strong>{sub.displayName || sub.username || "You"}</strong>
                  {sub.username ? <span>@{String(sub.username).replace(/^@/, "")}</span> : <span>Membership identity</span>}
                </span>
                <span className="main-vmw-face-state">
                  {sub.isPublicFace ? <Eye size={11} /> : <LockKeyhole size={11} />}
                  {sub.isPublicFace ? "Public face" : "Private record"}
                </span>
              </div>

              {bio ? <p className="main-vmw-bio">{bio}</p> : null}

              {stats.length > 0 ? (
                <dl className="main-vmw-substats">
                  {stats.map((stat) => (
                    <div key={stat.key} className="main-vmw-substat" data-stat={stat.key} data-zero={stat.isZero ? "true" : "false"}>
                      <dt>{stat.label}</dt>
                      <dd>{stat.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </section>
          ) : null}

          {membershipDetails.length > 0 || operationDetails.length > 0 ? (
            <section className="main-vmw-details" data-scope={operationDetails.length > 0 ? "owner" : "member"}>
              <div className="main-vmw-section-heading">
                <span className="main-vmw-section-icon" aria-hidden="true"><Shield size={15} /></span>
                <span>
                  <strong>Membership record</strong>
                  <small>Your access and standing here</small>
                </span>
              </div>

              {membershipDetails.length > 0 ? (
                <dl className="main-vmw-detail-grid">
                  {membershipDetails.map((row) => (
                    <div key={row.key} className="main-vmw-detail" data-detail-key={row.key} data-zero={isMeasuredZero(row.value) ? "true" : "false"}>
                      <dt>{row.label}</dt>
                      <dd>{formatDetail(row.value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {operationDetails.length > 0 ? (
                <div className="main-vmw-operations">
                  <div className="main-vmw-private-heading">
                    <LockKeyhole size={14} aria-hidden="true" />
                    <span>
                      <strong>Owner-only signals</strong>
                      <small>Only visible to permitted roles</small>
                    </span>
                  </div>
                  <dl className="main-vmw-operation-grid">
                    {operationDetails.map((row) => {
                      const zero = isMeasuredZero(row.value);
                      return (
                        <div key={row.key} className="main-vmw-operation" data-detail-key={row.key} data-zero={zero ? "true" : "false"}>
                          <dt>{row.label}</dt>
                          <dd>{formatDetail(row.value)}{zero ? <small>Clear</small> : null}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>

      <footer className="main-vmw-controls">
        <div className="main-vmw-controls-main">
          {[...primaryControls, ...relationshipControls].map((control) => (
            <ControlButton
              key={control.key}
              control={control}
              payload={payload}
              busyControl={busyControl}
              onControl={onControl}
            />
          ))}
        </div>
        {destructiveControls.length > 0 ? (
          <div className="main-vmw-controls-danger">
            {destructiveControls.map((control) => (
              <ControlButton
                key={control.key}
                control={control}
                payload={payload}
                busyControl={busyControl}
                onControl={onControl}
              />
            ))}
          </div>
        ) : null}
      </footer>
    </article>
  );
}
