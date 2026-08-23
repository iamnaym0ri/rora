import { useMemo, useState } from "react";
import { Flag, LogOut, UserRound, Users } from "lucide-react";

import axios from "../../axios.jsx";
import {
  CAPABILITY_DESCRIPTORS,
  VERSE_CAPABILITY,
  can,
} from "../../commands/verseAuthority.js";
import {
  COMMAND_REASON,
  cancelled,
  completed,
  failed,
} from "../../commands/commandResult.js";
import {
  VERSE_LIFECYCLE_ACTION,
  confirmDestructive,
} from "../../commands/commandConfirmation.js";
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
    description: firstText(
      verse.description,
      verse.builder_config?.description,
      recipe.summary,
      recipe.description,
    ),
    recipe: firstText(recipe.userFacingName, recipe.displayName, recipe.label, recipe.key),
    visibility: firstText(verse.visibility, rawPayload?.visibility, verseManifest?.privacy),
    owner: firstText(owner?.display_name, owner?.displayName, owner?.username),
    memberCount: Number.isFinite(resolvedCount) ? resolvedCount : null,
  };
}

function VerseIdentity({ facts }) {
  return (
    <section className="v-command-panel-audience-card" data-role="audience-verse-identity">
      <div className="v-command-panel-audience-title">
        <span className="v-command-panel-audience-avatar" aria-hidden="true">
          {facts.name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <strong>{facts.name}</strong>
          {facts.recipe && <span>{facts.recipe}</span>}
        </div>
      </div>
      {facts.description && <p>{facts.description}</p>}
      <dl className="v-command-panel-audience-facts">
        {facts.owner && <><dt>Run by</dt><dd>{facts.owner}</dd></>}
        {facts.visibility && <><dt>Access</dt><dd>{words(facts.visibility)}</dd></>}
        {facts.memberCount != null && <><dt>People</dt><dd>{facts.memberCount}</dd></>}
      </dl>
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
  return (
    <section className="v-command-panel-audience-card" data-role="audience-member-identity">
      <div className="v-command-panel-audience-title">
        <span className="v-command-panel-audience-avatar" aria-hidden="true">
          {avatar ? <img src={avatar} alt="" /> : <UserRound size={21} strokeWidth={1.8} />}
        </span>
        <div>
          <strong>{displayName}</strong>
          {username && <span>@{username}</span>}
        </div>
      </div>
      {firstText(profile.bio, userSubAccount?.bio) && <p>{firstText(profile.bio, userSubAccount?.bio)}</p>}
      <dl className="v-command-panel-audience-facts">
        <dt>Membership</dt><dd>Active</dd>
        <dt>Role</dt><dd>{words(actor?.role || "member")}</dd>
        {joined && <><dt>Joined</dt><dd>{joined}</dd></>}
      </dl>
    </section>
  );
}

function MemberCapabilities({ actor }) {
  const capabilities = [
    VERSE_CAPABILITY.MEMBERS_VIEW,
    VERSE_CAPABILITY.RESOURCES_VIEW,
    VERSE_CAPABILITY.MODERATION_REPORT,
  ].filter((key) => can(actor, key));
  if (capabilities.length === 0) return null;
  return (
    <section className="v-command-panel-audience-card" data-role="audience-member-capabilities">
      <div className="v-command-panel-audience-subhead">Available here</div>
      <ul className="v-command-panel-audience-capabilities">
        {capabilities.map((key) => <li key={key}>{CAPABILITY_DESCRIPTORS[key].label}</li>)}
      </ul>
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
  const [leaving, setLeaving] = useState(false);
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

  const leave = async () => {
    if (leaving || !actor?.hasStanding) return;
    const proceed = await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE, { name: facts.name });
    if (!proceed) {
      onSurfaceResult?.(cancelled({ message: "No change made." }));
      return;
    }
    setLeaving(true);
    try {
      await axios.post("/rora/main/verses/leave", {
        verseKey: firstText(userSubAccount?.versetype, recipeKey, "self_verse"),
        verseId: Number(verseId),
        reason: "left_from_command_panel",
      });
      onSurfaceResult?.(completed({ message: `You left ${facts.name}. Returning to your Verses…` }));
      setTimeout(() => onExitVerse?.(), 250);
    } catch (error) {
      onSurfaceResult?.(failed(
        COMMAND_REASON.BACKEND_REJECTED,
        error?.response?.data?.message || error?.response?.data?.error || "The membership could not be ended right now.",
      ));
      setLeaving(false);
    }
  };

  return (
    <div className="v-command-panel-audience" data-role="command-panel-audience-home" data-audience-tier={tier}>
      {tier === "member" && <MemberIdentity actor={actor} userSubAccount={userSubAccount} />}
      <VerseIdentity facts={facts} />
      {tier === "member" && <MemberCapabilities actor={actor} />}
      {tier === "member" && (
        <section className="v-command-panel-audience-card" data-role="audience-member-actions">
          <div className="v-command-panel-audience-subhead">Membership</div>
          <div className="v-command-panel-audience-actions">
            {reportCommand && (
              <button type="button" onClick={() => { void onRunCommand?.(reportCommand); }}>
                <Flag size={16} strokeWidth={1.8} aria-hidden="true" />
                Report this Verse
              </button>
            )}
            <button type="button" className="is-danger" onClick={() => { void leave(); }} disabled={leaving}>
              <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
              {leaving ? "Leaving…" : "Leave this Verse"}
            </button>
          </div>
          <p className="v-command-panel-audience-note">
            Leaving deactivates this membership. Rejoin within 30 days to restore the subaccount before its retained data is removed.
          </p>
        </section>
      )}
      {tier === "visitor" && (
        <section className="v-command-panel-audience-card" data-role="audience-visitor-state">
          <div className="v-command-panel-audience-title is-compact">
            <span className="v-command-panel-audience-avatar" aria-hidden="true"><Users size={20} strokeWidth={1.8} /></span>
            <div>
              <strong>Visiting</strong>
              <span>Public Verse information</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function CommandPanelVerseLifecycleControl({ actor, onSurfaceResult = null }) {
  const { verseId, verseName } = useVerse();
  const [pending, setPending] = useState(false);
  const [archived, setArchived] = useState(false);
  if (!actor?.isCanonicalOwner) return null;

  const archive = async () => {
    if (pending || archived) return;
    const proceed = await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE, { name: verseName });
    if (!proceed) {
      onSurfaceResult?.(cancelled({ message: "No change made." }));
      return;
    }
    setPending(true);
    try {
      await axios.post(`/verses/${encodeURIComponent(String(verseId))}/archive`);
      setArchived(true);
      onSurfaceResult?.(completed({
        message: `${verseName || "This Verse"} is archived. Everything is kept; use Exit Verse to return.`,
      }));
    } catch (error) {
      onSurfaceResult?.(failed(
        COMMAND_REASON.BACKEND_REJECTED,
        error?.response?.data?.error || error?.response?.data?.message || "The Verse could not be archived right now.",
      ));
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="v-command-panel-lifecycle" data-role="command-panel-verse-lifecycle">
      <div>
        <strong>Verse lifecycle</strong>
        <span>Archive removes the Verse from circulation but keeps its content, members, settings and design for restoration.</span>
      </div>
      <button type="button" onClick={() => { void archive(); }} disabled={pending || archived}>
        {pending ? "Archiving…" : archived ? "Archived" : "Archive Verse"}
      </button>
    </section>
  );
}
