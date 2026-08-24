// The Verse Membership Widget — what the Overview's container body shows when
// you pick a Verse.
//
// WHAT IT REPLACED. The body used to render the SUBACCOUNT: a profile card with
// an avatar, a bio and follower counts, plus a row of panels chosen by a
// registry keyed on the verse TEMPLATE. That worked while every Verse was one
// of four founder templates. A self-verse broke it twice over — its members
// mostly have no avatar (measured: 50 of 106 live self-verse subaccounts), and
// the template-keyed registry handed a Reader archive a "Messages" panel for
// messaging it does not have.
//
// So the body stops rendering a profile and starts rendering a MEMBERSHIP: what
// this Verse is, what your standing in it is, what is waiting for you, and the
// few things you can do from out here. The Verse decides what goes in it — this
// component renders a payload and owns no knowledge of any recipe.
//
// THE ONE RULE, restated where it is enforced:
//
//   The Overview can change YOUR RELATIONSHIP to a Verse, and can TELL you what
//   the Verse needs from you. It cannot change the Verse.
//
// `attention` rows are therefore rendered as counts with a way in, never as
// actions — see `AttentionRow` below.

import {
  Bell,
  ChevronRight,
  Crown,
  DoorOpen,
  Loader2,
  Shield,
  ShieldAlert,
  UserPlus,
} from "lucide-react";

import { verseHeroStyle } from "../../utils/verseHeroStyle.js";

const ROLE_BADGE = {
  owner: { label: "Owner", Icon: Crown },
  mod: { label: "Moderator", Icon: Shield },
};

const ATTENTION_ICON = {
  "moderation-queue": ShieldAlert,
  "access-requests": UserPlus,
  "setup-incomplete": Bell,
};

/**
 * A thing the Verse needs from you.
 *
 * READ-ONLY BY CONSTRUCTION. It shows a count and takes you into the Verse; it
 * never resolves the thing itself. Approving a join request or closing a report
 * is a judgement about a person or a piece of content, and making it from a
 * card that shows you neither is how a wrong call gets made quickly.
 */
function AttentionRow({ row, onOpen }) {
  const Icon = ATTENTION_ICON[row.key] || Bell;
  return (
    <button
      type="button"
      className="main-vmw-attention"
      data-attention-key={row.key}
      onClick={() => onOpen?.(row)}
    >
      <span className="main-vmw-attention-icon" aria-hidden="true"><Icon size={14} /></span>
      <span className="main-vmw-attention-copy">
        <strong>{row.count}</strong>
        <span>{row.label}</span>
      </span>
      <span className="main-vmw-attention-go">
        Open in Verse
        <ChevronRight size={13} aria-hidden="true" />
      </span>
    </button>
  );
}

export default function VerseMembershipWidget({
  payload,
  busyControl = "",
  onControl,
  onOpenAttention,
}) {
  if (!payload) {
    return <div className="main-vmw-empty">Pick a Verse to see your membership.</div>;
  }

  // A Verse that could not be read still gets a card. A Verse VANISHING from
  // your Overview is far more alarming than one that admits it has a problem.
  if (payload.available === false) {
    return (
      <div className="main-vmw-empty" data-role="verse-membership-unavailable">
        This Verse could not be reached just now. It is still yours — try again in a moment.
      </div>
    );
  }

  const { identity = {}, viewer = {}, facts = [], attention = [], controls = [] } = payload;
  const role = ROLE_BADGE[String(viewer.role || "").toLowerCase()];
  const sub = viewer.subaccount;
  const dormant = viewer.standing === "dormant";

  return (
    <article className="main-vmw" data-role="verse-membership-widget" data-verse-id={payload.verseId}>
      <header className="main-vmw-hero" style={verseHeroStyle(identity)}>
        <div className="main-vmw-hero-scrim" aria-hidden="true" />
        <div className="main-vmw-hero-copy">
          <span className="main-vmw-kicker">
            {payload.recipeLabel}
            {payload.isPredefined ? " · Rora" : ""}
          </span>
          <h3 className={identity.fontClass || ""}>{identity.name}</h3>
          {identity.tagline ? <p className="main-vmw-tagline">{identity.tagline}</p> : null}
        </div>
        <div className="main-vmw-hero-chips">
          {role ? (
            <span className="main-vmw-role" data-role-key={viewer.role}>
              <role.Icon size={12} aria-hidden="true" />
              {viewer.customRole || role.label}
            </span>
          ) : viewer.customRole ? (
            <span className="main-vmw-role" data-role-key="custom">{viewer.customRole}</span>
          ) : null}
          {dormant ? <span className="main-vmw-dormant">Dormant</span> : null}
          {viewer.muted ? <span className="main-vmw-muted-chip">Muted</span> : null}
        </div>
      </header>

      <div className="main-vmw-body">
        {/* Facts. Every one was measured — a Verse whose room count could not
            be read shows no room fact rather than "0 rooms". */}
        {facts.length > 0 ? (
          <dl className="main-vmw-facts">
            {facts.map((fact) => (
              <div key={fact.key} className="main-vmw-fact">
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {/* The subaccount, only where the recipe says it means something. A
            Reader subscriber has no public face in the archive, so the payload
            sends none and nothing is rendered here — rather than an empty
            profile shell standing in for a thing nobody was asked for. */}
        {sub ? (
          <div className="main-vmw-identity" data-has-identity={sub.hasIdentity ? "true" : "false"}>
            {sub.avatarUrl ? (
              <img src={sub.avatarUrl} alt="" className="main-vmw-avatar" />
            ) : (
              <span className="main-vmw-avatar is-fallback" aria-hidden="true">
                {String(sub.displayName || sub.username || identity.name || "V").charAt(0).toUpperCase()}
              </span>
            )}
            <span className="main-vmw-identity-copy">
              <strong>{sub.displayName || sub.username || "You"}</strong>
              {sub.username ? <span>@{sub.username}</span> : <span>Your identity here</span>}
            </span>
          </div>
        ) : null}

        {attention.length > 0 ? (
          <section className="main-vmw-attentions" aria-label="Waiting for you">
            {attention.map((row) => (
              <AttentionRow key={row.key} row={row} onOpen={onOpenAttention} />
            ))}
          </section>
        ) : null}

        <footer className="main-vmw-controls">
          {controls.map((control) => (
            <button
              key={control.key}
              type="button"
              className="main-vmw-control"
              data-control={control.key}
              data-tone={control.destructive ? "danger" : control.primary ? "primary" : "neutral"}
              disabled={busyControl === control.key}
              onClick={() => onControl?.(control, payload)}
            >
              {busyControl === control.key ? (
                <Loader2 size={13} className="main-vmw-spin" aria-hidden="true" />
              ) : control.primary ? (
                <DoorOpen size={13} aria-hidden="true" />
              ) : null}
              <span>{control.label}</span>
            </button>
          ))}
        </footer>
      </div>
    </article>
  );
}
