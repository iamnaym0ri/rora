// PHASE 11UX v2 — Channel Hub: Verse identity strip.
// Single 56px sticky identity row owned by the recipe. Replaces the
// global Rora navbar inside `four_region_chat` so the recipe satisfies
// core spec contract #9 (exactly one identity surface).
//
// Reads: verse.name + verse.glyph + recipe.userFacingName from
// rawPayload/manifest; currentUserRole from useVerse(); accent token
// from manifest.runtime.themeTokens.
//
// Actions: Invite (primary), Owner menu (owner-only), open-drawer (mobile).
// All wire to existing intents — emitIntent is the recipe API surface.
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import { isLegacyChannelHubDesignRetired } from "../../main/utils/channelHubDesignAuthority.js";
import "../../verse.css";

function pickVerseGlyph(verseName) {
  if (!verseName) return "V";
  const trimmed = String(verseName).trim();
  if (!trimmed) return "V";
  return trimmed.slice(0, 1).toUpperCase();
}

function gradientIndex(seed) {
  const raw = String(seed || "channel-hub");
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = ((hash << 5) - hash) + raw.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 6;
}

export default function VerseStripBlock({ ui, data }) {
  const {
    emitIntent,
    verseId,
    verseName,
    currentUserRole,
    verseManifest,
    rawPayload,
    recipeState,
    userSubAccount,
  } = useVerse();

  const resolvedName = useMemo(() => {
    if (typeof verseName === "string" && verseName.trim().length) return verseName;
    if (typeof data?.verseName === "string" && data.verseName.trim().length) return data.verseName;
    if (typeof ui?.title === "string" && ui.title.trim().length) return ui.title;
    return "Verse";
  }, [verseName, data?.verseName, ui?.title]);

  const recipeLabel = useMemo(() => {
    if (typeof ui?.recipeLabel === "string" && ui.recipeLabel.trim().length) return ui.recipeLabel;
    const userFacing = verseManifest?.recipe?.userFacingName || verseManifest?.recipe?.label;
    if (typeof userFacing === "string" && userFacing.trim().length) return userFacing;
    return null;
  }, [ui?.recipeLabel, verseManifest?.recipe]);

  const setupComplete = useMemo(() => {
    if (typeof rawPayload?.verse?.setupComplete === "boolean") return rawPayload.verse.setupComplete;
    if (typeof verseManifest?.runtime?.setupComplete === "boolean") return verseManifest.runtime.setupComplete;
    return false;
  }, [rawPayload?.verse?.setupComplete, verseManifest?.runtime?.setupComplete]);

  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";
  const legacyDesignRetired = isLegacyChannelHubDesignRetired({
    recipeKey: data?.recipeKey || verseManifest?.recipe?.key,
    descriptor: recipeState?.design_studio,
    verseId,
  });
  const selfRole = String(currentUserRole || "member").toLowerCase();
  const glyph = pickVerseGlyph(resolvedName);
  const verseBannerUrl = useMemo(() => {
    const direct = typeof rawPayload?.verse?.banner_url === "string" ? rawPayload.verse.banner_url.trim() : "";
    if (direct) return direct;
    const runtime = typeof verseManifest?.runtime?.verseBanner === "string" ? verseManifest.runtime.verseBanner.trim() : "";
    return runtime || "";
  }, [rawPayload?.verse?.banner_url, verseManifest?.runtime?.verseBanner]);
  const verseBannerGradient = gradientIndex(verseId || rawPayload?.verse?.id || resolvedName);

  const openInvite = () => {
    emitIntent({
      type: "OPEN_INVITE_SHEET",
      from: "VerseStripBlock",
      payload: { recipe: data?.recipeKey || verseManifest?.recipe?.key || null },
    });
  };

  const openOwnerMenu = () => {
    if (!isOwner) return;
    emitIntent({
      type: "OPEN_VERSE_SETTINGS",
      from: "VerseStripBlock",
      payload: {},
    });
  };

  const openMobileDrawer = () => {
    emitIntent({ type: "TOGGLE_VERSE_DRAWER", from: "VerseStripBlock" });
  };

  const openDesign = (payload = {}) => {
    emitIntent({ type: "OPEN_DESIGN_CUSTOMIZE_SHEET", from: "VerseStripBlock", payload });
  };

  // PHASE 11UX Phase 4 — Adaptive Verse Command Panel trigger and
  // access-request notification. The button surfaces the panel for
  // non-keyboard users; the pending-count pill is owner-only and reads
  // from recipeState so it stays truthful (no fake counts).
  const openCommandPanel = () => {
    emitIntent({ type: "OPEN_COMMAND_PANEL", from: "VerseStripBlock", payload: {} });
  };
  const pendingAccessCount = useMemo(() => {
    if (!isOwner) return 0;
    const all = Array.isArray(recipeState?.access_requests) ? recipeState.access_requests : [];
    return all.filter((r) => String(r?.status || "pending") === "pending").length;
  }, [isOwner, recipeState?.access_requests]);
  const openAccessRequests = () => {
    emitIntent({ type: "OPEN_ACCESS_REQUESTS_SHEET", from: "VerseStripBlock", payload: {} });
  };

  // blueprint §6 — current-user chip on the Verse strip. Clicking it
  // opens the Channel Hub account overlay in self-edit mode (`mode:
  // "self_edit"`), the same overlay the member rail opens. This is the
  // sixth entry point, and it short-circuits the "find your own row" UX
  // (especially helpful in large Verses).
  const selfProfile = userSubAccount?.profiledata || {};
  const selfDisplayName = String(selfProfile.displayName || selfProfile.name || "").trim();
  const selfPfp = typeof selfProfile.pfp === "string" ? selfProfile.pfp.trim() : "";
  const selfInitial = selfDisplayName.slice(0, 1).toUpperCase() || "?";
  const openMyAccount = () => {
    emitIntent({
      type: "OPEN_CHANNEL_HUB_ACCOUNT",
      from: "VerseStripBlock",
      payload: {
        mode: "self_edit",
        member: {
          id: userSubAccount?.user_id,
          subaccount_id: userSubAccount?.id,
          role: String(currentUserRole || "member"),
          display_name: selfDisplayName,
          avatar_url: selfPfp,
          metadata: selfProfile.metadata || {},
        },
      },
    });
  };

  return (
    <div
      className="v-verse-strip"
      data-role="topbar"
      data-recipe={data?.recipeKey || "channel_hub"}
      data-banner-state={verseBannerUrl ? "image" : "fallback"}
    >
      <div
        className="v-verse-strip-banner"
        data-role="verse-banner"
        data-gradient={verseBannerGradient}
        style={verseBannerUrl ? { backgroundImage: `url(${verseBannerUrl})` } : undefined}
        aria-hidden="true"
      />
      <button
        type="button"
        className="v-verse-strip-drawer-btn"
        onClick={openMobileDrawer}
        title="Open rooms & channels"
        aria-label="Open rooms and channels drawer"
      >
        <span aria-hidden="true">≡</span>
      </button>

      <span className="v-verse-strip-glyph" aria-hidden="true">{glyph}</span>

      <span className="v-verse-strip-name" data-role="verse-name">
        {resolvedName}
      </span>

      {recipeLabel && !setupComplete && (
        <span className="v-verse-strip-pill" data-role="recipe-pill">{recipeLabel}</span>
      )}

      <span className="v-verse-strip-spacer" />

      {isOwner && !verseBannerUrl && setupComplete === false ? (
        <button
          type="button"
          className="v-verse-strip-add-banner"
          data-role="add-banner"
          onClick={() => openDesign({ focusField: "banner" })}
          title="Add a verse banner"
        >
          Add banner
        </button>
      ) : null}

      <button
        type="button"
        className="v-verse-strip-command"
        data-role="command-panel-trigger"
        onClick={openCommandPanel}
        title="Open command panel (Ctrl/Cmd+K)"
        aria-label="Open command panel"
      >
        <span className="v-verse-strip-command-icon" aria-hidden="true">⌘</span>
        <span className="v-verse-strip-command-label">Command Center</span>
        <span className="v-verse-strip-command-key" aria-hidden="true">K</span>
      </button>

      {isOwner && pendingAccessCount > 0 && (
        <button
          type="button"
          className="v-verse-strip-access-pending"
          data-role="access-requests-trigger"
          data-pending-count={pendingAccessCount}
          onClick={openAccessRequests}
          title={`${pendingAccessCount} access request${pendingAccessCount === 1 ? "" : "s"} pending`}
        >
          Requests · {pendingAccessCount}
        </button>
      )}

      <button
        type="button"
        className="v-verse-strip-invite"
        data-role="invite-button"
        onClick={openInvite}
      >
        Invite
      </button>

      {isOwner && !legacyDesignRetired && (
        <button
          type="button"
          className="v-verse-strip-design"
          data-role="design-button"
          onClick={() => openDesign()}
          title="Customize design"
        >
          Design
        </button>
      )}

      {userSubAccount?.id ? (
        <button
          type="button"
          className="v-verse-strip-account"
          data-role="self-account-chip"
          onClick={openMyAccount}
          title="Open my Channel Hub account"
          aria-label={`Open your Channel Hub account (${selfDisplayName || "you"})`}
        >
          {selfPfp
            ? <img src={selfPfp} alt="" />
            : <span className="v-verse-strip-account-initial" aria-hidden="true">{selfInitial}</span>}
          <span className="v-verse-strip-account-name">{selfDisplayName || "You"}</span>
          {(selfRole === "owner" || selfRole === "mod") ? (
            <span className="v-verse-strip-account-role" data-role="role">
              {selfRole === "owner" ? "OWNER" : "MOD"}
            </span>
          ) : null}
        </button>
      ) : null}

      {isOwner ? (
        <button
          type="button"
          className="v-verse-strip-owner"
          data-role="owner-menu"
          onClick={openOwnerMenu}
          title="Owner menu"
        >
          Owner
        </button>
      ) : (
        <span
          className="v-verse-strip-presence"
          data-role="presence-dot"
          aria-label="Connection healthy"
          title="Service: healthy"
        />
      )}
    </div>
  );
}
