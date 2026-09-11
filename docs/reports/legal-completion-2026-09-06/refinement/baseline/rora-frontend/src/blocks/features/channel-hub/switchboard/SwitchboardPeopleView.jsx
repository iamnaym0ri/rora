// Channel Hub Switchboard — People surface (Phase 4A-R3A presentation, R5B live).
//
// Membership and ACTIVE PRESENCE are explicitly distinct: presence is a separate
// labeled group, never inferred from membership or authorship. Role labels are
// display output only — no role editing, delegation, ban, or capability control
// exists here. A profile open is a typed intent routed to the existing account
// owner, and only rendered when the server descriptor supplies it.
//
// Two modes: the R5B live path renders from the R5A controller `pane` snapshot
// with all real states; the legacy path (`people` envelope) preserves the R3
// standalone harness.

import { AvatarTile } from "./switchboardBits.jsx";
import { memberPresenceLabel, makeIntent, INTENT } from "./switchboardViewModel.js";
import { derivePeopleView, CONTEXT_VIEW_STATUS } from "./contextPresentationAdapter.js";
import {
  ContextSkeleton,
  ContextEmpty,
  ContextNotice,
  ContextOffline,
  ContextStaleBanner,
  ContextLoadMore,
} from "./SwitchboardContextStates.jsx";

// The here-now chip is the same member identity as the row below it, so it
// opens the same profile through the same server-issued intent. It becomes a
// button only when that intent exists — presence alone never confers a target.
function PresentMember({ member, onAction }) {
  const label = `Open profile for ${member.displayName}, here now`;
  const face = (
    <>
      <AvatarTile name={member.displayName} size="sm" role={member.role} avatar={member.avatar} />
      <span className="sbw-people-active-name">{member.displayName}</span>
    </>
  );
  if (member.profileAvailable && member.profileIntent) {
    return (
      <li className="sbw-people-active-item">
        <button
          type="button"
          className="sbw-people-active-btn"
          aria-label={label}
          onClick={() => onAction && onAction(member.profileIntent)}
        >
          {face}
        </button>
      </li>
    );
  }
  return (
    <li className="sbw-people-active-item">
      <span className="sbw-people-active-static">{face}</span>
    </li>
  );
}

function PeopleRow({ member, onAction }) {
  const presenceLabel = memberPresenceLabel(member.presenceState);
  const suffix = `${member.role}${member.isSelf ? ", you" : ""}, ${presenceLabel}`;
  const meta = (
    <>
      <AvatarTile name={member.displayName} size="md" role={member.role} avatar={member.avatar} />
      <span className="sbw-people-meta">
        <span className="sbw-people-name">
          {member.displayName}
          {member.isSelf && <span className="sbw-people-you">You</span>}
        </span>
        <span className="sbw-people-sub">
          <span className={`sbw-role sbw-role-${member.role}`}>{member.role}</span>
        </span>
      </span>
      <span className={`sbw-people-presence sbw-presence-${member.presenceState}`}>
        {presenceLabel}
      </span>
    </>
  );

  if (member.profileAvailable && member.profileIntent) {
    return (
      <li className="sbw-people-row">
        <button
          type="button"
          className="sbw-people-btn"
          aria-label={`Open profile for ${member.displayName}, ${suffix}`}
          onClick={() => onAction && onAction(member.profileIntent)}
        >
          {meta}
        </button>
      </li>
    );
  }
  // No server-supplied profile intent → identity is shown but not clickable.
  return (
    <li className="sbw-people-row">
      <div className="sbw-people-btn sbw-people-static" aria-label={`${member.displayName}, ${suffix}`}>
        {meta}
      </div>
    </li>
  );
}

function PeopleLive({ pane, onAction, onAppend, onRetry }) {
  const view = derivePeopleView(pane);

  if (view.initialLoading) return <ContextSkeleton rows={6} label="Loading people…" />;
  if (view.denied) return <ContextNotice httpStatus={view.httpStatus} />;
  if (!view.hasData) {
    if (view.status === CONTEXT_VIEW_STATUS.OFFLINE) return <ContextOffline />;
    if (view.status === CONTEXT_VIEW_STATUS.UNAVAILABLE) {
      return <ContextNotice httpStatus={view.httpStatus} onRetry={onRetry} />;
    }
    return <ContextEmpty>No members to show here yet.</ContextEmpty>;
  }
  // Loaded but genuinely empty (data present, zero eligible rows).
  if (view.members.length === 0) return <ContextEmpty>No members to show here yet.</ContextEmpty>;

  const stale = view.status === CONTEXT_VIEW_STATUS.STALE || view.status === CONTEXT_VIEW_STATUS.OFFLINE;

  return (
    <div className="sbw-people">
      {stale && <ContextStaleBanner rateLimited={view.rateLimited} onRetry={view.retriable ? onRetry : null} />}

      {view.activeMembers.length > 0 && (
        <section className="sbw-people-section" aria-label="Here now">
          <p className="sbw-people-kicker">
            <span className="sbw-presence-live-dot" aria-hidden="true" />
            Here now · {view.activeCount || view.activeMembers.length}
          </p>
          <ul className="sbw-people-active">
            {view.activeMembers.map((member) => (
              <PresentMember key={member.subaccountId} member={member} onAction={onAction} />
            ))}
          </ul>
        </section>
      )}

      <section className="sbw-people-section" aria-label="Members">
        <p className="sbw-people-kicker">
          Members{view.membershipCount != null ? ` · ${view.membershipCount}` : ""}
        </p>
        <ul className="sbw-people-list">
          {view.members.map((member) => (
            <PeopleRow key={member.subaccountId} member={member} onAction={onAction} />
          ))}
        </ul>
        {view.nextCursor && (
          <ContextLoadMore onClick={onAppend} appending={view.appending} label="Load more members" />
        )}
      </section>
    </div>
  );
}

export default function SwitchboardPeopleView({ people, pane, verseId, onIntent, onAction, onAppend, onRetry }) {
  // R5B live path.
  if (pane) return <PeopleLive pane={pane} onAction={onAction} onAppend={onAppend} onRetry={onRetry} />;

  // Legacy R3 standalone-harness path (people envelope with presenceState).
  const members = Array.isArray(people?.members) ? people.members : [];
  const activeMembers = members.filter((m) => m.presenceState === "active");
  return (
    <div className="sbw-people">
      {activeMembers.length > 0 && (
        <section className="sbw-people-section" aria-label="Active now">
          <p className="sbw-people-kicker">
            <span className="sbw-presence-live-dot" aria-hidden="true" />
            Here now · {activeMembers.length}
          </p>
          <ul className="sbw-people-active">
            {activeMembers.map((m) => (
              <li key={m.subaccountId} className="sbw-people-active-item">
                <AvatarTile name={m.displayName} size="sm" role={m.role} />
                <span className="sbw-people-active-name">{m.displayName}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="sbw-people-section" aria-label="Members">
        <p className="sbw-people-kicker">Members · {members.length}</p>
        <ul className="sbw-people-list">
          {members.map((m) => (
            <li key={m.subaccountId} className="sbw-people-row">
              <button
                type="button"
                className="sbw-people-btn"
                aria-label={`${m.displayName}, ${m.role}${m.membershipState === "inactive" ? ", inactive member" : ""}, ${memberPresenceLabel(m.presenceState)}`}
                onClick={() => onIntent && onIntent(makeIntent(INTENT.OPEN_PROFILE, { verseId, subaccountId: m.subaccountId }))}
              >
                <AvatarTile name={m.displayName} size="md" role={m.role} />
                <span className="sbw-people-meta">
                  <span className="sbw-people-name">{m.displayName}</span>
                  <span className="sbw-people-sub">
                    <span className={`sbw-role sbw-role-${m.role}`}>{m.role}</span>
                    {m.membershipState === "inactive" && <span className="sbw-people-inactive">inactive</span>}
                  </span>
                </span>
                <span className={`sbw-people-presence sbw-presence-${m.presenceState}`}>
                  {memberPresenceLabel(m.presenceState)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
