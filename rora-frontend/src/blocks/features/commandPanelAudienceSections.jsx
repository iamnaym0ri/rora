import { aboutCapabilityLabel, verseDescription } from '../../commands/commandInformation.js';
import CommandVerseLifecyclePage from '../../commands/pages/CommandVerseLifecyclePage.jsx';
import { useMemo, useState } from "react";
import axios from '../../axios.jsx';
import useCommandOperation from '../../commands/pages/useCommandOperation.js';
import { commandOutcome } from '../../commands/commandOutcome.js';
import { COMMAND_REASON, cancelled, failed } from '../../commands/commandResult.js';
import { VERSE_LIFECYCLE_ACTION, confirmDestructive } from '../../commands/commandConfirmation.js';
import {
  BadgeCheck,
  Flag,
  House,
  KeyRound,
  LogOut,
  UserRound,
  Users,
} from "lucide-react";

import {
  CAPABILITY_DESCRIPTORS,
  VERSE_CAPABILITY,
  resolveActorCapabilities,
} from "../../commands/verseAuthority.js";
import { useVerse } from "../../verseContext.js";

function words(value) {
  return String(value || "")
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function firstText(...values) {
  return values.find((value) => typeof value === "string" && value.trim())?.trim() || null;
}

// Leaving a Verse, shared by Overview (desktop) and the phone Settings page
// (owner, 28 Oct): one confirmation, one durable operation, the same receipt
// and the same retry of the same request when the outcome is uncertain.
export function useVerseLeave({ verseId, name, actor, userSubAccount, recipeKey, onSurfaceResult }) {
  const [leaving, setLeaving] = useState(false);
  const [leaveReceipt, setLeaveReceipt] = useState(null);
  const [leaveUncertain, setLeaveUncertain] = useState(false);
  const leaveOperation = useCommandOperation(`verse:${verseId}:leave`);
  const leave = async (retry = false) => {
    const pending = leaveOperation.current();
    if (leaving || (pending && retry !== true) || leaveReceipt || !actor?.hasStanding || actor?.isCanonicalOwner) return;
    if (retry === true && !pending) return;
    const proceed = retry === true || await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE, { name, confirmLabel: `Leave ${name || 'this Verse'}` });
    if (!proceed) {
      onSurfaceResult?.(cancelled({ message: 'No change made.' }));
      return;
    }
    setLeaving(true);
    try {
      const body = pending?.body || {
        verseKey: firstText(userSubAccount?.versetype, recipeKey, 'self_verse'),
        verseId: Number(verseId),
        reason: 'left_from_command_panel',
      };
      if (!pending && !await leaveOperation.begin({ body })) throw new Error('unconfirmed');
      if (!leaveOperation.live()) return;
      const response = await axios.post("/rora/main/verses/leave", body);
      if (!leaveOperation.live()) return;
      const until = formatDate(response.data?.canRejoinBefore);
      if (!until) throw new Error('unconfirmed');
      await leaveOperation.settle(); setLeaveUncertain(false);
      setLeaveReceipt(`You left ${name}. Rejoin before ${until} to restore your Verse persona.`);
      setLeaving(false);
    } catch (error) {
      if (!leaveOperation.live()) return;
      if (error.response?.data?.code === 'VERSE_ALREADY_LEFT') { await leaveOperation.settle(); setLeaveUncertain(false); setLeaveReceipt('You have already left this Verse.'); setLeaving(false); return; }
      const uncertain = commandOutcome({ error }).outcomeState === 'uncertain';
      if (!uncertain) await leaveOperation.settle();
      setLeaveUncertain(uncertain);
      onSurfaceResult?.(failed(
        COMMAND_REASON.BACKEND_REJECTED,
        error?.response?.data?.message || error?.response?.data?.error || 'The membership could not be ended right now.',
      ));
      setLeaving(false);
    }
  };
  return { leave, leaving, leaveReceipt, leaveUncertain, pending: leaveOperation.pending };
}

function userIdOf(row) {
  const value = Number(row?.id ?? row?.user_id ?? row?.userId);
  return Number.isFinite(value) ? value : null;
}

function verseFacts({ verseName, rawPayload, verseManifest, ownerUserId, memberCount }) {
  const verse = rawPayload?.verse || {};
  const members = Array.isArray(verse.members) ? verse.members : [];
  const owner = members.find((row) => userIdOf(row) === Number(ownerUserId)) || null;
  const recipe = verseManifest?.recipe || {};
  const resolvedCount = Number(verse.member_count ?? memberCount);
  return {
    name: firstText(verse.name, rawPayload?.name, verseName) || "This Verse",
    description: verseDescription(rawPayload, verseManifest),
    recipe: firstText(recipe.userFacingName, recipe.displayName, recipe.label, recipe.key),
    visibility: firstText(verse.visibility, rawPayload?.visibility, verseManifest?.privacy),
    owner: firstText(owner?.display_name, owner?.displayName, owner?.username),
    memberCount: Number.isFinite(resolvedCount) ? resolvedCount : null,
  };
}

function roleLabel(actor) {
  if (actor?.roleIsCustom) {
    return actor.customRoles?.find((role) => role.id === actor.role)?.name || actor.customRoles?.find((role) => role.id === actor.role)?.label || "Custom role";
  }
  return words(actor?.role || "member");
}

function AudienceCardHeader({ icon: Icon, title, description }) {
  return (
    <header className="v-command-panel-audience-card-head">
      <span className="v-command-panel-audience-card-icon" aria-hidden="true">
        <Icon size={17} strokeWidth={1.8} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </header>
  );
}

function VerseIdentity({ facts }) {
  return (
    <section className="v-command-panel-audience-card" data-role="audience-verse-identity">
      <AudienceCardHeader
        icon={House}
        title="About this Verse"
        description="The shared space, its owner and who can find it."
      />
      <div className="v-command-panel-audience-card-body v-command-panel-audience-summary">
        <div className="v-command-panel-audience-primary">
          <div className="v-command-panel-audience-title">
            <span className="v-command-panel-audience-avatar" aria-hidden="true">
              {facts.name.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{facts.name}</strong>
              <span>{facts.recipe || "Shared Verse"}</span>
            </div>
          </div>
          {facts.description && <p>{facts.description}</p>}
        </div>
        <dl className="v-command-panel-audience-facts">
          {facts.owner && <><dt>Run by</dt><dd>{facts.owner}</dd></>}
          {facts.visibility && <><dt>Access</dt><dd>{words(facts.visibility)}</dd></>}
          {facts.memberCount != null && <><dt>People</dt><dd>{facts.memberCount}</dd></>}
        </dl>
      </div>
    </section>
  );
}

function MemberIdentity({ actor, userSubAccount }) {
  const profile = userSubAccount?.profiledata || {};
  const displayName = firstText(
    profile.displayName,
    profile.name,
    userSubAccount?.display_name,
    userSubAccount?.username,
  ) || "Your account";
  const username = firstText(profile.username, userSubAccount?.username);
  const avatar = firstText(profile.pfp, userSubAccount?.avatar_url);
  const joined = formatDate(userSubAccount?.membership?.joined_at || userSubAccount?.membership?.joinedAt);
  const bio = firstText(profile.bio, userSubAccount?.bio);
  return (
    <section className="v-command-panel-audience-card" data-role="audience-member-identity">
      <AudienceCardHeader
        icon={UserRound}
        title="Your Verse profile"
        description="The identity attached to your membership in this space."
      />
      <div className="v-command-panel-audience-card-body v-command-panel-audience-summary">
        <div className="v-command-panel-audience-primary">
          <div className="v-command-panel-audience-title">
            <span className="v-command-panel-audience-avatar" aria-hidden="true">
              {avatar ? <img src={avatar} alt="" /> : <UserRound size={21} strokeWidth={1.8} />}
            </span>
            <div>
              <strong>{displayName}</strong>
              {username && <span>@{username}</span>}
            </div>
          </div>
          {bio && <p>{bio}</p>}
        </div>
        <dl className="v-command-panel-audience-facts">
          <dt>Membership</dt><dd>Active</dd>
          <dt>Role</dt><dd>{roleLabel(actor)}</dd>
          {actor?.roleIsCustom && <><dt>Role type</dt><dd>Custom</dd></>}
          <dt>Profile</dt><dd>This Verse only</dd>
          {joined && <><dt>Joined</dt><dd>{joined}</dd></>}
        </dl>
      </div>
    </section>
  );
}

function MemberCapabilities({ actor, recipeKey }) {
  const preferredOrder = [
    VERSE_CAPABILITY.MEMBERS_VIEW,
    VERSE_CAPABILITY.RESOURCES_VIEW,
    VERSE_CAPABILITY.CHAT_WRITE,
    VERSE_CAPABILITY.MODERATION_REPORT,
  ];
  const granted = resolveActorCapabilities(actor);
  const capabilities = [
    ...preferredOrder.filter((key) => granted.includes(key)),
    ...granted.filter((key) => !preferredOrder.includes(key)),
  ];
  return (
    <section className="v-command-panel-audience-card" data-role="audience-member-capabilities">
      <AudienceCardHeader
        icon={KeyRound}
        title="Your access"
        description="What your current Verse role allows you to do."
      />
      <div className="v-command-panel-audience-card-body">
        <div className="v-command-panel-audience-access-summary">
          <span className="v-command-panel-audience-role-chip">{roleLabel(actor)}</span>
          <span>{capabilities.length} {capabilities.length === 1 ? "permission" : "permissions"} available</span>
        </div>
        <ul className="v-command-panel-audience-capabilities">
          {capabilities.map((key) => (
            <li key={key}>
              <BadgeCheck size={16} strokeWidth={1.8} aria-hidden="true" />
              <span>{aboutCapabilityLabel(recipeKey, key, CAPABILITY_DESCRIPTORS[key]?.label || "Additional Verse permission")}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function CommandPanelAudienceHomeSection({
  actor,
  tier,
  commands = [],
  recipeKey = null,
  onRunCommand = null,
  onSurfaceResult = null,
  onExitVerse = null,
  showMembershipControls = true,
}) {
  const {
    verseId,
    verseName,
    rawPayload,
    verseManifest,
    userSubAccount,
    ownerUserId,
    memberCount,
  } = useVerse();
  const facts = useMemo(
    () => verseFacts({ verseName, rawPayload, verseManifest, ownerUserId, memberCount }),
    [verseName, rawPayload, verseManifest, ownerUserId, memberCount],
  );
  const reportCommand = useMemo(
    () => commands.find((command) => command?.enabled
      && command?.intent === "OPEN_REPORT_TARGET_SHEET"
      && command?.payload?.target_type === "verse") || null,
    [commands],
  );

  const { leave, leaving, leaveReceipt, leaveUncertain, pending: leavePending } = useVerseLeave({ verseId, name: facts.name, actor, userSubAccount, recipeKey, onSurfaceResult });

  return (
    <div className="v-command-panel-audience" data-role="command-panel-audience-home" data-audience-tier={tier}>
      {tier === "member" && <MemberIdentity actor={actor} userSubAccount={userSubAccount} />}
      <VerseIdentity facts={facts} />
      {tier === "member" && <MemberCapabilities actor={actor} />}
      {/* On the phone, reporting and leaving live in Settings (owner, 28 Oct). */}
      {showMembershipControls && tier === "member" && !actor?.isCanonicalOwner && (
        <section className="v-command-panel-audience-card" data-role="audience-member-actions">
          <AudienceCardHeader
            icon={BadgeCheck}
            title="Membership controls"
            description="Report a concern or manage your place in this Verse."
          />
          <div className="v-command-panel-audience-card-body">
            <div className="v-command-panel-audience-actions v-command-panel-audience-action-list">
              {reportCommand && (
                <div className="v-command-panel-audience-action-row">
                  <div>
                    <strong>Report this Verse</strong>
                    <span>Flag this shared space for review.</span>
                  </div>
                  <button type="button" onClick={() => { void onRunCommand?.(reportCommand); }}>
                    <Flag size={16} strokeWidth={1.8} aria-hidden="true" />
                    Report this Verse
                  </button>
                </div>
              )}
              <div className="v-command-panel-audience-action-row">
                <div>
                  <strong>Leave this Verse</strong>
                  <span>Deactivate your membership and return to your Verse list.</span>
                </div>
                <button type="button" className="is-danger" onClick={() => { void leave(); }} disabled={leaving || leaveUncertain || !!leaveReceipt || !!leavePending}>
                  <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
                  {leaving ? "Leaving…" : "Leave this Verse"}
                </button>
              </div>
            </div>
            <p className="v-command-panel-audience-note">
              Leaving deactivates this membership. Rejoin within 30 days to restore the subaccount before its retained data is removed.
            </p>
          </div>
        </section>
      )}
      {leaveReceipt && <div role="status"><p>{leaveReceipt}</p><button type="button" onClick={onExitVerse}>Return to your Verses</button></div>}
      {(leaveUncertain || leavePending) && <div role="status"><p>Leaving could not be confirmed. You can retry the same request. If you already left, it will confirm that result.</p><button type="button" disabled={leaving} onClick={() => leave(true)}>Retry leaving</button></div>}
      {tier === "visitor" && (
        <section className="v-command-panel-audience-card" data-role="audience-visitor-state">
          <AudienceCardHeader
            icon={Users}
            title="Your access"
            description="What is available while you visit this Verse."
          />
          <div className="v-command-panel-audience-card-body">
            <div className="v-command-panel-audience-title is-compact">
              <span className="v-command-panel-audience-avatar" aria-hidden="true"><Users size={20} strokeWidth={1.8} /></span>
              <div>
                <strong>Visiting</strong>
                <span>Public Verse information</span>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function CommandPanelVerseLifecycleControl({ actor, inline = false }) {
  const { verseId, verseName, rawPayload } = useVerse();
  // The display name ("BroadR"), not the route name ("broadr").
  const name = [rawPayload?.verse?.name, rawPayload?.name, verseName].find(value => typeof value === 'string' && value.trim())?.trim();
  return <CommandVerseLifecyclePage verseId={verseId} verseName={name} actor={actor} inline={inline} />;
}

// About shows the Verse and what your role allows (owner, 27 Oct); your own
// Verse profile lives on Overview.
export function CommandPanelAboutSection({ actor }) {
  const { verseName, rawPayload, verseManifest, ownerUserId, memberCount } = useVerse();
  const facts = verseFacts({ verseName, rawPayload, verseManifest, ownerUserId, memberCount });
  return <div className="v-command-panel-audience" data-role="command-panel-about">
    <VerseIdentity facts={facts} />
    {actor?.isInsider && <MemberCapabilities actor={actor} recipeKey={verseManifest?.recipe?.key} />}
    {!actor?.isInsider && <p className="cp-task-description">You’re visiting. Only public information is shown here.</p>}
  </div>;
}
