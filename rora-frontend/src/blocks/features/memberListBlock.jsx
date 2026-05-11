// PHASE 11UX v2 — Channel Hub: member rail.
// Replaces the predefined `chatroomMembers` block for `four_region_chat`.
// Satisfies core contracts:
//   #7  Members first-class — owner self-row always shown
//   #1  Invite reachable on every viewport — tile pinned at foot
//   P0b-19  Default groups: OWNERS / MODS / ONLINE / OFFLINE
//
// Reads: currentUserRole + userSubAccount from useVerse(); presence
// roster from rawPayload.verse.presenceMembers (when available) plus the
// owner's own row from rawPayload.verse.ownerProfile. The block degrades
// honestly: when presence data is unavailable, the owner still appears
// and the rail says "nobody else here yet — invite someone" instead of
// "No one active right now" (which lies when the current user is here).
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function pickAvatarGlyph(name) {
  if (!name) return "?";
  const trimmed = String(name).trim();
  if (!trimmed) return "?";
  return trimmed.slice(0, 1).toUpperCase();
}

function groupMembers(members, currentUserId, ownerUserId, currentUserRole) {
  const owners = [];
  const mods   = [];
  const online = [];
  const offline = [];
  const seen = new Set();
  const list = Array.isArray(members) ? members : [];
  list.forEach((m) => {
    if (!m || m.id == null) return;
    if (seen.has(m.id)) return;
    seen.add(m.id);
    const role = String(m.role || "").toLowerCase();
    const presence = String(m.presence || (m.online ? "online" : "offline")).toLowerCase();
    if (role === "owner") owners.push({ ...m, role, presence });
    else if (role === "mod" || role === "moderator") mods.push({ ...m, role, presence });
    else if (presence === "online" || presence === "active") online.push({ ...m, role, presence });
    else offline.push({ ...m, role, presence });
  });
  // Owner self-row: if current user is owner and no owner rendered, inject.
  if (currentUserRole === "owner" && currentUserId != null && !owners.some((m) => Number(m.id) === Number(currentUserId))) {
    owners.unshift({
      id: currentUserId,
      name: "You",
      role: "owner",
      presence: "online",
      isCurrentUser: true,
    });
  } else if (ownerUserId != null && !owners.some((m) => Number(m.id) === Number(ownerUserId))) {
    owners.unshift({ id: ownerUserId, name: "Owner", role: "owner", presence: "online" });
  }
  return { owners, mods, online, offline };
}

function MemberRow({ member }) {
  const presenceClass = member.presence === "online" || member.presence === "active"
    ? "is-online"
    : "is-offline";
  return (
    <div className="v-member-row" data-role="member-row" data-presence={member.presence}>
      <span className={`v-member-dot ${presenceClass}`} aria-hidden="true" />
      <span className="v-member-avatar" aria-hidden="true">{pickAvatarGlyph(member.name)}</span>
      <span className="v-member-name">
        {member.isCurrentUser ? `${member.name} · you` : member.name}
      </span>
      {member.role === "owner" && (
        <span className="v-member-role-chip" data-role="owner-chip">OWN</span>
      )}
      {(member.role === "mod" || member.role === "moderator") && (
        <span className="v-member-role-chip" data-role="mod-chip">MOD</span>
      )}
    </div>
  );
}

function MemberGroup({ label, members }) {
  if (!members.length) return null;
  return (
    <div className="v-member-group" data-group={label.toLowerCase()}>
      <div className="v-member-group-label">
        {label} · {members.length}
      </div>
      {members.map((m) => <MemberRow key={`${label}-${m.id}`} member={m} />)}
    </div>
  );
}

export default function MemberListBlock({ ui }) {
  const {
    emitIntent,
    currentUserRole,
    userSubAccount,
    ownerUserId,
    rawPayload,
  } = useVerse();

  const currentUserId = useMemo(() => {
    if (userSubAccount?.id != null) return userSubAccount.id;
    if (userSubAccount?.user_id != null) return userSubAccount.user_id;
    return null;
  }, [userSubAccount]);

  const currentUserName = useMemo(() => {
    return userSubAccount?.display_name
      || userSubAccount?.username
      || (currentUserRole === "owner" ? "You" : "Member");
  }, [userSubAccount, currentUserRole]);

  const memberSource = useMemo(() => {
    const presence = rawPayload?.verse?.presenceMembers;
    if (Array.isArray(presence)) return presence;
    const members = rawPayload?.verse?.members;
    if (Array.isArray(members)) return members;
    return [];
  }, [rawPayload?.verse?.presenceMembers, rawPayload?.verse?.members]);

  // Ensure the current user is in the list when they're the owner — the
  // predefined source might not include them in the presence roster but
  // the user *is* here, by definition.
  const augmented = useMemo(() => {
    if (currentUserId == null) return memberSource;
    if (memberSource.some((m) => Number(m?.id) === Number(currentUserId))) return memberSource;
    return [
      ...memberSource,
      {
        id: currentUserId,
        name: currentUserName,
        role: currentUserRole || "member",
        presence: "online",
        isCurrentUser: true,
      },
    ];
  }, [memberSource, currentUserId, currentUserName, currentUserRole]);

  const grouped = useMemo(
    () => groupMembers(augmented, currentUserId, ownerUserId, currentUserRole),
    [augmented, currentUserId, ownerUserId, currentUserRole]
  );

  const totalVisible =
    grouped.owners.length + grouped.mods.length +
    grouped.online.length + grouped.offline.length;

  const onInvite = () => {
    emitIntent({ type: "OPEN_INVITE_SHEET", from: "MemberListBlock" });
  };

  return (
    <div className="v-member-rail" data-role="member-rail">
      <div className="v-member-rail-head">
        <span className="v-member-rail-title">{ui?.title || "Here"}</span>
        <span className="v-member-rail-count">{totalVisible}</span>
      </div>

      <div className="v-member-rail-body">
        <MemberGroup label="OWNERS" members={grouped.owners} />
        <MemberGroup label="MODS"   members={grouped.mods} />
        <MemberGroup label="ONLINE" members={grouped.online} />
        <MemberGroup label="OFFLINE" members={grouped.offline} />

        {totalVisible <= 1 && (
          <div className="v-member-rail-aside">nobody else here yet — invite someone.</div>
        )}
      </div>

      <div className="v-member-rail-foot" data-role="invite-tile">
        <button
          type="button"
          className="v-member-rail-invite"
          onClick={onInvite}
        >
          + Invite
        </button>
        <div className="v-member-rail-invite-hint">
          Share the link, QR, or send it to a friend.
        </div>
      </div>
    </div>
  );
}
