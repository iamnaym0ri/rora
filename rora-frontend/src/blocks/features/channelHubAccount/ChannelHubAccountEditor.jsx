// Channel Hub account editor — self-edit form behind the overlay.
//
// Wires the new patch endpoint:
//
//   PATCH /verses/:verseId/accounts/me
//
// The legacy `/verses/settings` path stays accepted by the server for one
// release cycle; the FE now consistently uses the dedicated route so
// audit + moderation + cap enforcement run as a single code path.
//
// Save handler additionally calls `refreshVerseMembers({ verseId })` so
// the member rail row reflects the updated card without a re-entry.

import { useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import LinksEditor from "./LinksEditor.jsx";
import MediaPicker from "./MediaPicker.jsx";

function cleanString(value, max, fallback = "") {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return fallback;
  if (!Number.isFinite(max)) return raw;
  return raw.slice(0, max);
}

export default function ChannelHubAccountEditor({
  profile,
  policy,
  verseId,
  verseType,
  onSaved,
  onCancel,
}) {
  const { patchUserSubAccount, refreshVerseMembers, refetchVerseSettings } = useVerse();
  const editableSet = useMemo(() => new Set(policy?.editableFields || []), [policy]);
  const optionalSet = useMemo(() => new Set(policy?.optionalFields || []), [policy]);

  const [draft, setDraft] = useState({
    displayName: profile?.displayName || "",
    pfp:    profile?.pfp || "",
    banner: profile?.banner || "",
    bio:    profile?.bio || "",
    links:  Array.isArray(profile?.links) ? profile.links : [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft({
      displayName: profile?.displayName || "",
      pfp:    profile?.pfp || "",
      banner: profile?.banner || "",
      bio:    profile?.bio || "",
      links:  Array.isArray(profile?.links) ? profile.links : [],
    });
  }, [profile]);

  const showBannerField = optionalSet.has("banner") && editableSet.has("banner");
  const showBioField    = optionalSet.has("bio")    && editableSet.has("bio");
  const showLinksField  = optionalSet.has("links")  && editableSet.has("links");
  const displayNameMax = Number(policy?.caps?.displayName?.max) || 80;
  const bioMax = Number(policy?.caps?.bio?.max) || 400;
  const linkMax = Number(policy?.caps?.links?.max) || 6;
  const isDirty = useMemo(() => {
    const current = {
      displayName: profile?.displayName || "",
      pfp: profile?.pfp || "",
      banner: profile?.banner || "",
      bio: profile?.bio || "",
      links: Array.isArray(profile?.links) ? profile.links : [],
    };
    return JSON.stringify(current) !== JSON.stringify(draft);
  }, [draft, profile]);
  const cleanedDisplayName = cleanString(draft.displayName, displayNameMax);
  const displayNameRemaining = displayNameMax - String(draft.displayName || "").length;
  const bioCount = String(draft.bio || "").length;
  const linksValid = !showLinksField || (Array.isArray(draft.links) && draft.links.length <= linkMax);
  const canSave = isDirty && !!cleanedDisplayName && bioCount <= bioMax && linksValid && !busy;

  const onSave = async () => {
    if (busy) return;
    const displayName = cleanString(draft.displayName, displayNameMax);
    if (!displayName) {
      setError("Display name is required.");
      return;
    }
    setBusy(true);
    setError("");

    const patch = { displayName };
    if (editableSet.has("pfp"))   patch.pfp    = draft.pfp || null;
    if (showBannerField) patch.banner = draft.banner || null;
    if (showBioField)    patch.bio    = cleanString(draft.bio, bioMax, "");
    if (showLinksField)  {
      // Drop empty rows before submit; the server normalizer also drops
      // them but stripping here keeps the wire payload tight.
      patch.links = (Array.isArray(draft.links) ? draft.links : [])
        .map((entry) => ({
          label: typeof entry?.label === "string" ? entry.label.trim() : "",
          url:   typeof entry?.url   === "string" ? entry.url.trim()   : "",
        }))
        .filter((entry) => entry.url.length > 0);
    }

    try {
      const res = await axios.patch(`/verses/${encodeURIComponent(verseId)}/accounts/me`, patch);
      const account = res?.data?.account;
      if (account) {
        // Patch the in-memory userSubAccount so the overlay self-card and
        // any consumer of `useVerse().userSubAccount` reflect the save
        // instantly without a refetch. The full hydrate happens via the
        // member roster refresh below.
        patchUserSubAccount?.((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            profiledata: {
              ...(prev.profiledata || {}),
              displayName: account.displayName ?? prev.profiledata?.displayName,
              name:        account.displayName ?? prev.profiledata?.name,
              pfp:         account.pfp ?? prev.profiledata?.pfp ?? null,
              ...(account.banner !== undefined ? { banner: account.banner } : {}),
              ...(account.bio    !== undefined ? { bio:    account.bio    } : {}),
              ...(account.links  !== undefined ? { links:  account.links  } : {}),
              metadata: {
                ...(prev.profiledata?.metadata || {}),
                ...(account.metadata || {}),
              },
            },
          };
        });
      }
      // Best-effort rail refresh so the member row matches the saved card.
      // The helper is optional — older shells without the helper will
      // simply skip this and fall back to next-entry hydration.
      try {
        await refreshVerseMembers?.({ verseId });
      } catch (refreshErr) {
        // Refresh failures must not block the save UX.
        console.warn("refreshVerseMembers failed", refreshErr);
      }
      // Some legacy consumers still read `verseSettings`; keep the
      // refresh call so they don't go stale.
      refetchVerseSettings?.();
      onSaved?.(account || null);
    } catch (e) {
      const data = e?.response?.data || {};
      const fieldHint = data.field ? ` (${data.field})` : "";
      const reasonHint = data.reason ? ` [${data.reason}]` : "";
      setError(`${data.error || e?.message || "Failed to save account."}${fieldHint}${reasonHint}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v-ch-account-editor" data-busy={busy ? "true" : "false"}>
      <div className="v-sheet-row">
        <label className="v-sheet-label">{policy?.labels?.displayName || "Display name"}</label>
        <input
          className="v-sheet-input"
          maxLength={displayNameMax}
          value={draft.displayName}
          onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
          disabled={busy || !editableSet.has("displayName")}
        />
        {displayNameRemaining <= 16 ? (
          <div className="v-sheet-counter">{String(draft.displayName || "").length} / {displayNameMax}</div>
        ) : null}
      </div>

      {editableSet.has("pfp") ? (
        <div className="v-sheet-row v-ch-account-avatar-controls">
          <MediaPicker
            kind="pfp"
            label={policy?.labels?.pfp || "Avatar"}
            currentUrl={draft.pfp}
            verseType={verseType}
            verseId={verseId}
            onUploaded={(url) => setDraft((prev) => ({ ...prev, pfp: url || "" }))}
            disabled={busy}
            hidePreview
          />
        </div>
      ) : null}

      {showBannerField ? (
        <div className="v-sheet-row">
          <MediaPicker
            kind="banner"
            label={policy?.labels?.banner || "Banner"}
            currentUrl={draft.banner}
            verseType={verseType}
            verseId={verseId}
            onUploaded={(url) => setDraft((prev) => ({ ...prev, banner: url || "" }))}
            disabled={busy}
          />
        </div>
      ) : null}

      {showBioField ? (
        <div className="v-sheet-row">
          <label className="v-sheet-label">{policy?.labels?.bio || "About"}</label>
          <textarea
            className="v-sheet-input v-sheet-textarea"
            rows={4}
            maxLength={bioMax}
            value={draft.bio}
            onChange={(e) => setDraft((prev) => ({ ...prev, bio: e.target.value }))}
            disabled={busy}
          />
          <div className="v-sheet-counter">{bioCount} / {bioMax}</div>
        </div>
      ) : null}

      {showLinksField ? (
        <div className="v-sheet-row">
          <label className="v-sheet-label">{policy?.labels?.links || "Links"}</label>
          <LinksEditor
            value={draft.links}
            onChange={(next) => setDraft((prev) => ({ ...prev, links: next }))}
            caps={policy?.caps?.links}
            disabled={busy}
          />
        </div>
      ) : null}

      {error ? <div className="v-sheet-error" data-role="sheet-error">{error}</div> : null}

      <div className="v-ch-account-editor-metadata" data-role="account-edit-metadata">
        <div className="v-ch-account-metadata-row" data-meta-key="identifier">
          <span className="v-ch-account-metadata-label">identifier</span>
          <span className="v-ch-account-metadata-value" data-mono="true">
            {profile?.metadata?.identifier || "Unavailable"}
          </span>
        </div>
        <div className="v-ch-account-metadata-row" data-meta-key="role">
          <span className="v-ch-account-metadata-label">role</span>
          <span className="v-ch-account-metadata-value">{profile?.role || "member"}</span>
        </div>
        <div className="v-ch-account-metadata-row" data-meta-key="joined">
          <span className="v-ch-account-metadata-label">joined</span>
          <span className="v-ch-account-metadata-value">{profile?.joinedAt || "Unknown"}</span>
        </div>
      </div>

      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="v-sheet-btn primary" onClick={onSave} disabled={!canSave}>
          {busy ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  );
}
