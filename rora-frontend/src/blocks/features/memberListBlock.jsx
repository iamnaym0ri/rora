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
  // PHASE 11UX Phase 3 — Presence is not a truthful signal yet, so the
  // rail uses an honest "EVERYONE" bucket for members instead of fake
  // online/offline groups. Per the spec: "Do not fake presence."
  const everyone = [];
  const seen = new Set();
  const list = Array.isArray(members) ? members : [];
  list.forEach((m) => {
    if (!m || m.id == null) return;
    if (seen.has(Number(m.id))) return;
    seen.add(Number(m.id));
    const role = String(m.role || "").toLowerCase();
    const hasPresence = m.presence != null;
    const presence = hasPresence ? String(m.presence).toLowerCase() : null;
    const isOwnerRole = role === "owner" || Number(m.id) === Number(ownerUserId);
    const isCurrentUser = currentUserId != null && Number(m.id) === Number(currentUserId);
    const enriched = { ...m, role: isOwnerRole ? "owner" : role, presence, isCurrentUser: !!(m.isCurrentUser || isCurrentUser) };
    if (isOwnerRole) owners.push(enriched);
    else if (role === "mod" || role === "moderator") mods.push(enriched);
    else everyone.push(enriched);
  });
  // Owner self-row: if current user is owner and no owner rendered, inject.
  if (currentUserRole === "owner" && currentUserId != null && !owners.some((m) => Number(m.id) === Number(currentUserId))) {
    owners.unshift({
      id: currentUserId,
      name: "You",
      role: "owner",
      presence: null,
      isCurrentUser: true,
    });
  } else if (ownerUserId != null && !owners.some((m) => Number(m.id) === Number(ownerUserId))) {
    owners.unshift({ id: ownerUserId, name: "Owner", role: "owner", presence: null });
  }
  const pinSelf = (listToSort) => listToSort.slice().sort((a, b) => Number(!!b.isCurrentUser) - Number(!!a.isCurrentUser));
  return { owners: pinSelf(owners), mods: pinSelf(mods), everyone: pinSelf(everyone) };
}

function MemberRow({ member, onOpen }) {
  // PHASE 11UX Phase 3 — Presence dot only renders when we have a real
  // presence signal. Otherwise the rail stays silent rather than lying.
  const presenceClass = member.presence === "online" || member.presence === "active"
    ? "is-online"
    : member.presence === "offline" ? "is-offline" : "is-unknown";
  return (
    <button
      type="button"
      className="v-member-row"
      data-role="member-row"
      data-presence={member.presence || "unknown"}
      data-self={member.isCurrentUser ? "true" : "false"}
      onClick={() => onOpen?.(member)}
    >
      {member.presence != null && (
        <span className={`v-member-dot ${presenceClass}`} aria-hidden="true" />
      )}
      {member.avatar_url ? (
        <img className="v-member-avatar-img" src={member.avatar_url} alt="" />
      ) : (
        <span className="v-member-avatar" aria-hidden="true">{pickAvatarGlyph(member.name)}</span>
      )}
      <span className="v-member-name">
        {member.isCurrentUser ? `${member.name} · you` : member.name}
      </span>
      {member.role === "owner" && (
        <span className="v-member-role-chip" data-role="owner-chip">OWN</span>
      )}
      {(member.role === "mod" || member.role === "moderator") && (
        <span className="v-member-role-chip" data-role="mod-chip">MOD</span>
      )}
    </button>
  );
}

function MemberGroup({ label, members, onOpen }) {
  if (!members.length) return null;
  return (
    <div className="v-member-group" data-group={label.toLowerCase()}>
      <div className="v-member-group-label">
        {label} · {members.length}
      </div>
      {members.map((m) => <MemberRow key={`${label}-${m.id}`} member={m} onOpen={onOpen} />)}
    </div>
  );
}

export default function MemberListBlock() {
  const {
    emitIntent,
    currentUserRole,
    userSubAccount,
    ownerUserId,
    rawPayload,
  } = useVerse();

  const currentUserId = useMemo(() => {
    if (userSubAccount?.user_id != null) return userSubAccount.user_id;
    if (userSubAccount?.userId != null) return userSubAccount.userId;
    if (userSubAccount?.id != null) return userSubAccount.id;
    return null;
  }, [userSubAccount]);

  const currentUserName = useMemo(() => {
    return userSubAccount?.profiledata?.displayName
      || userSubAccount?.profiledata?.name
      || userSubAccount?.display_name
      || userSubAccount?.username
      || (currentUserRole === "owner" ? "You" : "Member");
  }, [userSubAccount, currentUserRole]);

  // PHASE 11UX Phase 3 — Live verse membership now reaches the rail via
  // rawPayload.verse.members on first hydrate (see verseService.verse()).
  // Each row carries { id, role, display_name, username, avatar_url }.
  // Presence (online/offline) is not yet truthful; we omit the dot when
  // there's no presence signal rather than fake one.
  const memberSource = useMemo(() => {
    const members = rawPayload?.verse?.members;
    if (Array.isArray(members) && members.length) {
      return members.map((m) => ({
        ...m,
        name: m.display_name || m.username || `User ${m.id}`,
      }));
    }
    const presence = rawPayload?.verse?.presenceMembers;
    if (Array.isArray(presence)) return presence;
    return [];
  }, [rawPayload?.verse?.members, rawPayload?.verse?.presenceMembers]);

  // Ensure the current user is in the list when they're the owner — the
  // predefined source might not include them in the presence roster but
  // the user *is* here, by definition.
  //
  // PHASE 11UX Phase 4 — Synthetic self-row carries no presence. There is
  // no real presence pubsub yet, and the prior "online" fallback was a
  // lie that contradicted the audit's "do not fake presence" requirement.
  const augmented = useMemo(() => {
    if (currentUserId == null) return memberSource;
    if (memberSource.some((m) => Number(m?.id) === Number(currentUserId))) return memberSource;
    return [
      ...memberSource,
      {
        id: currentUserId,
        subaccount_id: userSubAccount?.id ?? null,
        name: currentUserName,
        role: currentUserRole || "member",
        presence: null,
        isCurrentUser: true,
        display_name: currentUserName,
        username: userSubAccount?.profiledata?.username || userSubAccount?.username || null,
        avatar_url: userSubAccount?.profiledata?.pfp || null,
        banner_url: userSubAccount?.profiledata?.banner || null,
        bio: userSubAccount?.profiledata?.bio || "",
        links: Array.isArray(userSubAccount?.profiledata?.links) ? userSubAccount.profiledata.links : [],
        metadata: userSubAccount?.profiledata?.metadata || null,
      },
    ];
  }, [memberSource, currentUserId, currentUserName, currentUserRole, userSubAccount]);

  const grouped = useMemo(
    () => groupMembers(augmented, currentUserId, ownerUserId, currentUserRole),
    [augmented, currentUserId, ownerUserId, currentUserRole]
  );

  const totalVisible =
    grouped.owners.length + grouped.mods.length + grouped.everyone.length;

  const onOpenMember = (member) => {
    emitIntent({
      type: "OPEN_CHANNEL_HUB_ACCOUNT",
      from: "MemberListBlock",
      payload: { member },
    });
  };

  return (
    <div className="v-member-rail" data-role="member-rail">
      <div className="v-member-rail-head">
        <span className="v-member-rail-title">Members</span>
        <span className="v-member-rail-count">· {totalVisible}</span>
      </div>

      <div className="v-member-rail-body">
        <MemberGroup label="OWNERS"  members={grouped.owners} onOpen={onOpenMember} />
        <MemberGroup label="MODS"    members={grouped.mods} onOpen={onOpenMember} />
        <MemberGroup label="MEMBERS" members={grouped.everyone} onOpen={onOpenMember} />

        {totalVisible <= 1 && (
          <div className="v-member-rail-aside">
            You're the only one here.
            <button
              type="button"
              className="v-member-rail-inline-invite"
              onClick={() => emitIntent({ type: "OPEN_INVITE_SHEET", from: "MemberListBlock" })}
            >
              Invite someone
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
