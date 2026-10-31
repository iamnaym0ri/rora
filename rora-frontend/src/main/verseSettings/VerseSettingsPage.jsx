import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import { resolveBackerBadgeState } from "../../components/BackerBadge.jsx";
import SettingsErrorBanner from "../settings/components/SettingsErrorBanner.jsx";
import SettingsPolicyNotice from "../settings/components/SettingsPolicyNotice.jsx";
import SettingsFooterBar from "../settings/components/SettingsFooterBar.jsx";
import BlocksSection from "./components/BlocksSection.jsx";
import LeaveVerseModal from "./components/LeaveVerseModal.jsx";
import OwnedVerseLifecycleSection from "./components/OwnedVerseLifecycleSection.jsx";
import { toastApiError } from "./components/SettingsToastErrors.jsx";
import VerseJoinedManager from "./components/VerseJoinedManager.jsx";
import VerseSettingsLayout from "./components/VerseSettingsLayout.jsx";
import VerseSettingsRail from "./components/VerseSettingsRail.jsx";
import VerseSystemSection from "./components/VerseSystemSection.jsx";
import useBlocks from "./hooks/useBlocks.js";
import { useUserModeration } from "../moderation/userModerationContext.js";
import useJoinedVerseList from "./hooks/useJoinedVerseList.js";
import useOwnedVerseLifecycle from "./hooks/useOwnedVerseLifecycle.js";
import useVerseRootSettings from "./hooks/useVerseRootSettings.js";
import LoadingState from "../../components/LoadingState.jsx";
import useMobileViewport from "../mobile/useMobileViewport.js";
import {
  buildVerseSystemDefaults,
  VERSE_SYSTEM_GROUPS,
} from "./lib/verseSettingsRegistry.js";
import "../main.css";
import VerseSupportAccessSection from "./components/VerseSupportAccessSection.jsx";


const JOINED_SECTION = {
  key: "joined-manager",
  label: "Join Manager",
};

// Translation Layer V2 / A4 — owner archive + restore. Placed here because this
// is where Verse settings already live; it is deliberately not a new surface and
// not the Command Panel.
const LIFECYCLE_SECTION = {
  key: "verse-lifecycle",
  label: "Your Verses",
};

const BLOCKS_SECTION = {
  key: "blocks",
  label: "Blocked Users",
};

// PHASE 4 (Admin control plane) — the owner's side of the Verse support
// drawbridge. Placed here for the same reason the lifecycle section is: this is
// where Verse settings already live, and consenting to support access is a
// settings decision, not a new surface.
const SUPPORT_SECTION = {
  key: "support-access",
  label: "Rora Support Access",
};

function formatTime(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString();
}

function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function titleCaseVerse(value) {
  const key = normalizeVerseKey(value);
  if (!key) return "Verse";
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function resolveSubaccountUsername(row) {
  const profileData = row?.profileData && typeof row.profileData === "object" ? row.profileData : {};
  const raw =
    profileData.username
    || profileData.handle
    || profileData.userName
    || row?.username
    || "";
  return String(raw || "").replace(/^@/, "").trim();
}

function normalizeBackerBadgeRows(payload) {
  const seen = new Set();
  const activeRows = [
    ...(Array.isArray(payload?.visible) ? payload.visible : []),
    ...(Array.isArray(payload?.overflow) ? payload.overflow : []),
  ];

  return activeRows
    .map((row) => {
      const subaccountId = Number(row?.id);
      const verseKey = normalizeVerseKey(row?.verseKey || row?.verseName || row?.verse_type);
      if (!Number.isFinite(subaccountId) || subaccountId <= 0 || !verseKey) return null;
      if (seen.has(subaccountId)) return null;
      seen.add(subaccountId);

      const badgeState = resolveBackerBadgeState(row);
      return {
        ...row,
        id: subaccountId,
        verseKey,
        label: String(row?.verseName || "").trim() || titleCaseVerse(verseKey),
        username: resolveSubaccountUsername(row),
        isBacker: badgeState.isBacker,
        backerBadgeTier: badgeState.backerBadgeTier,
        showBackerBadge: badgeState.showBackerBadge,
        shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
      };
    })
    .filter(Boolean);
}

export default function VerseSettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isPhone } = useMobileViewport();
  const {
    loading,
    saving,
    unavailable,
    loadError,
    errors,
    meta,
    draftVerseSystem,
    dirtyVerseSystemGroups,
    hasDirty,
    setVerseSystemField,
    discardChanges,
    saveChanges,
    reload,
  } = useVerseRootSettings();
  const {
    loading: joinedLoading,
    error: joinedError,
    joinedRows,
    leavingKey,
    leaveVerse,
    reload: reloadJoined,
  } = useJoinedVerseList();
  const {
    loading: lifecycleLoading,
    error: lifecycleError,
    ownedRows,
    archivedRows,
    busyVerseId,
    archiveVerse,
    restoreVerse,
    updateAuthorDescription,
    reload: reloadLifecycle,
  } = useOwnedVerseLifecycle();
  const {
    loading: blocksLoading,
    loadError: blocksLoadError,
    blocks,
    restricted: restrictedUsers,
    pendingUserId,
    query,
    setQuery,
    searching,
    searchError,
    candidate,
    removeBlock,
    reload: reloadBlocks,
  } = useBlocks();
  const { openBlock } = useUserModeration();

  const sections = useMemo(
    () => [
      ...VERSE_SYSTEM_GROUPS.map((group) => ({ key: group.key, label: group.label })),
      LIFECYCLE_SECTION,
      SUPPORT_SECTION,
      JOINED_SECTION,
      BLOCKS_SECTION,
    ],
    []
  );

  const [activeSection, setActiveSection] = useState(sections[0]?.key || "data");
  const [phoneSectionKey, setPhoneSectionKey] = useState("");
  const sectionRefs = useRef(new Map());
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [archiveConfirmId, setArchiveConfirmId] = useState(null);
  const [leavingBusy, setLeavingBusy] = useState(false);
  const [backerBadgeLoading, setBackerBadgeLoading] = useState(false);
  const [backerBadgeError, setBackerBadgeError] = useState("");
  const [backerBadgeRows, setBackerBadgeRows] = useState([]);
  const [savingBackerBadge, setSavingBackerBadge] = useState(false);
  const contentScrollerRef = useRef(null);

  const dirtyCount = dirtyVerseSystemGroups.length;
  const verseSystemFieldCount = useMemo(
    () => VERSE_SYSTEM_GROUPS.reduce((total, group) => total + (Array.isArray(group.fields) ? group.fields.length : 0), 0),
    []
  );

  const errorByKeyPath = useMemo(() => {
    const map = new Map();
    for (const entry of errors || []) {
      if (!entry?.keyPath || map.has(entry.keyPath)) continue;
      map.set(entry.keyPath, entry.message);
    }
    return map;
  }, [errors]);

  const registerSectionRef = useCallback((sectionKey, node) => {
    if (node) {
      sectionRefs.current.set(sectionKey, node);
      return;
    }
    sectionRefs.current.delete(sectionKey);
  }, []);

  const selectVerseSettingsSection = useCallback((sectionKey) => {
    setActiveSection(sectionKey);
    if (isPhone) {
      setPhoneSectionKey(sectionKey);
      return;
    }

    const node = sectionRefs.current.get(sectionKey);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isPhone]);

  useEffect(() => {
    if (!isPhone && phoneSectionKey) setPhoneSectionKey("");
  }, [isPhone, phoneSectionKey]);

  useEffect(() => {
    if (!isPhone) return undefined;
    const frame = window.requestAnimationFrame(() => {
      contentScrollerRef.current?.scrollTo?.({ top: 0, behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isPhone, phoneSectionKey]);

  useEffect(() => {
    if (isPhone) return undefined;
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") {
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
        if (visible.length === 0) return;
        const sectionKey = visible[0].target.getAttribute("data-verse-settings-section");
        if (sectionKey) setActiveSection(sectionKey);
      },
      {
        root: contentScrollerRef.current || null,
        rootMargin: "-18% 0px -65% 0px",
        threshold: [0.12, 0.3, 0.55],
      }
    );

    for (const node of sectionRefs.current.values()) {
      observer.observe(node);
    }

    return () => observer.disconnect();
  }, [isPhone, loading, loadError, unavailable]);

  const resetRecommendations = useCallback(() => {
    const defaults = buildVerseSystemDefaults().recommendations;
    for (const [fieldKey, value] of Object.entries(defaults)) {
      setVerseSystemField("recommendations", fieldKey, value);
    }
  }, [setVerseSystemField]);

  const loadBackerBadgeRows = useCallback(async () => {
    setBackerBadgeLoading(true);
    setBackerBadgeError("");

    try {
      const response = await axios.get("/rora/main/cockpit");
      const nextRows = normalizeBackerBadgeRows(response?.data || {});
      setBackerBadgeRows(nextRows);
    } catch (error) {
      setBackerBadgeRows([]);
      setBackerBadgeError(error?.response?.data?.error || "Failed to load backer badge settings.");
    } finally {
      setBackerBadgeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBackerBadgeRows();
  }, [loadBackerBadgeRows]);

  const showBackerBadgeManager = useMemo(
    () => backerBadgeLoading || !!backerBadgeError || backerBadgeRows.some((row) => row.isBacker),
    [backerBadgeError, backerBadgeLoading, backerBadgeRows]
  );

  const handleLeaveConfirm = useCallback(async (verseRef) => {
    setLeavingBusy(true);
    try {
      const ok = await leaveVerse(verseRef, "left_from_main_settings");
      if (!ok) return;
      toast.success("Verse left successfully");
      setLeaveTarget(null);
      await Promise.all([reload(), reloadJoined(), loadBackerBadgeRows()]);
    } catch (error) {
      toastApiError(error, "Failed to leave verse.");
    } finally {
      setLeavingBusy(false);
    }
  }, [leaveVerse, loadBackerBadgeRows, reload, reloadJoined]);

  const handleArchiveVerse = useCallback(async (row) => {
    try {
      await archiveVerse(row.verseId);
      setArchiveConfirmId(null);
      toast.success(`${row.name} archived`);
    } catch (error) {
      toastApiError(error, "Failed to archive this Verse.");
    }
  }, [archiveVerse]);

  const handleRestoreVerse = useCallback(async (row) => {
    try {
      await restoreVerse(row.verseId);
      toast.success(`${row.name} restored`);
    } catch (error) {
      toastApiError(error, "Failed to restore this Verse.");
    }
  }, [restoreVerse]);

  const handleAuthorDescription = useCallback(async (row, description) => {
    try {
      await updateAuthorDescription(row.verseId, description);
      toast.success(description ? `Author note saved for ${row.name}.` : `Author note removed from ${row.name}.`);
    } catch (error) {
      toastApiError(error, "Failed to update the Verse author note.");
    }
  }, [updateAuthorDescription]);

  // Settings hands off to the ONE platform modal instead of blocking outright.
  // Someone reaching Settings to block a person is exactly who should be shown
  // that restrict exists, and what the two actually do.
  const handleAddBlock = useCallback(async (candidateUser) => {
    const result = await openBlock({
      id: candidateUser?.id ?? candidateUser,
      username: candidateUser?.username,
      name: candidateUser?.name,
    });
    if (result) await reloadBlocks();
    return !!result;
  }, [openBlock, reloadBlocks]);

  const handleRemoveBlock = useCallback(async (targetUserId) => {
    try {
      const ok = await removeBlock(targetUserId, "block");
      if (ok) toast.success("User unblocked");
      return ok;
    } catch (error) {
      toastApiError(error, "Failed to unblock user.");
      return false;
    }
  }, [removeBlock]);

  const handleRemoveRestriction = useCallback(async (targetUserId) => {
    try {
      const ok = await removeBlock(targetUserId, "restrict");
      if (ok) toast.success("Restriction removed");
      return ok;
    } catch (error) {
      toastApiError(error, "Failed to remove the restriction.");
      return false;
    }
  }, [removeBlock]);

  const handleToggleBackerBadge = useCallback(async (targetRow) => {
    if (!targetRow?.id || savingBackerBadge) return;

    setSavingBackerBadge(true);
    try {
      const response = await axios.post("/rora/main/cockpit/backer-badge", {
        subaccountId: targetRow.id,
        showBackerBadge: !(targetRow.showBackerBadge !== false),
      });
      const badgeState = resolveBackerBadgeState(response?.data);
      setBackerBadgeRows((prev) => prev.map((row) => (
        String(row.id) === String(targetRow.id)
          ? {
              ...row,
              isBacker: badgeState.isBacker,
              backerBadgeTier: badgeState.backerBadgeTier,
              showBackerBadge: badgeState.showBackerBadge,
              shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
            }
          : row
      )));
      toast.success(badgeState.showBackerBadge ? "Backer badge shown on this verse profile." : "Backer badge hidden on this verse profile.");
    } catch (error) {
      toastApiError(error, "Failed to update backer badge visibility.");
    } finally {
      setSavingBackerBadge(false);
    }
  }, [savingBackerBadge]);

  const handleBackToPrevious = useCallback(() => {
    if (isPhone && phoneSectionKey) {
      setPhoneSectionKey("");
      return;
    }

    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    const fallbackPath = String(location.state?.settingsReturnTo || "").trim();
    if (fallbackPath) {
      navigate(fallbackPath, { replace: true });
      return;
    }

    navigate("/app", { replace: true });
  }, [isPhone, location.state?.settingsReturnTo, navigate, phoneSectionKey]);

  const phoneSectionTitle = useMemo(() => (
    sections.find((section) => section.key === phoneSectionKey)?.label || "Verse Settings"
  ), [phoneSectionKey, sections]);

  const shouldRenderSection = useCallback((sectionKey) => (
    !isPhone || phoneSectionKey === sectionKey
  ), [isPhone, phoneSectionKey]);

  const header = (
    <div className="main-verse-root-head">
      <div className="main-verse-root-head-left">
        <button
          type="button"
          className="main-circle-btn main-settings-back-btn"
          aria-label={isPhone && phoneSectionKey ? "Back to Verse settings" : "Back to Main"}
          onClick={handleBackToPrevious}
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="main-settings-page-title">{isPhone && phoneSectionKey ? phoneSectionTitle : "Verse Settings"}</h1>
          <p className="main-settings-page-subtitle">
            System-level controls for learning, recommendations, joined verse management, and blocks.
          </p>
        </div>
      </div>
      <div className="main-settings-head-status">
        <p>Last update: {formatTime(meta.updatedAt)}</p>
      </div>
    </div>
  );

  const statusCard = (
    <div className="main-settings-status-card">
      <h3>Status</h3>
      <p>
        <span>Schema version</span>
        <strong>{meta.version || 1}</strong>
      </p>
      <p>
        <span>System controls</span>
        <strong>{verseSystemFieldCount}</strong>
      </p>
      <p>
        <span>Joined verses</span>
        <strong>{joinedRows.length}</strong>
      </p>
      <p>
        <span>Verses you own</span>
        <strong>{ownedRows.length}</strong>
      </p>
      <p>
        <span>Archived</span>
        <strong>{archivedRows.length}</strong>
      </p>
      <p>
        <span>Blocked users</span>
        <strong>{blocks.length}</strong>
      </p>
      <small>Verse settings stays visually aligned with main settings while keeping verse-specific controls separate.</small>
    </div>
  );

  let content = null;

  if (loading) {
    content = (
      <div className="main-settings-state-card">
        <LoadingState />
      </div>
    );
  } else if (unavailable) {
    content = (
      <div className="main-settings-state-card is-error">
        <p>{loadError || "Verse settings unavailable."}</p>
        <button type="button" className="main-settings-retry-btn" onClick={() => reload()}>
          Retry
        </button>
      </div>
    );
  } else if (loadError) {
    content = (
      <div className="main-settings-state-card is-error">
        <p>{loadError}</p>
        <button type="button" className="main-settings-retry-btn" onClick={() => reload()}>
          Retry
        </button>
      </div>
    );
  } else {
    content = (
      <>
        <SettingsErrorBanner errors={errors} />
        <SettingsPolicyNotice meta={meta} hasDirty={hasDirty} saving={saving} onReload={reload} />

        <VerseSystemSection
          groups={isPhone && phoneSectionKey
            ? VERSE_SYSTEM_GROUPS.filter((group) => group.key === phoneSectionKey)
            : VERSE_SYSTEM_GROUPS}
          draftVerseSystem={draftVerseSystem}
          meta={meta}
          errorByKeyPath={errorByKeyPath}
          saving={saving}
          onFieldChange={setVerseSystemField}
          onResetRecommendations={resetRecommendations}
          registerSectionRef={registerSectionRef}
        />


        {shouldRenderSection(LIFECYCLE_SECTION.key) ? (
          <OwnedVerseLifecycleSection
            sectionKey={LIFECYCLE_SECTION.key}
            title={LIFECYCLE_SECTION.label}
            innerRef={(node) => registerSectionRef(LIFECYCLE_SECTION.key, node)}
            loading={lifecycleLoading}
            error={lifecycleError}
            ownedRows={ownedRows}
            archivedRows={archivedRows}
            busyVerseId={busyVerseId}
            confirmingVerseId={archiveConfirmId}
            onRequestArchive={(row) => setArchiveConfirmId(row.verseId)}
            onCancelArchive={() => setArchiveConfirmId(null)}
            onConfirmArchive={(row) => { void handleArchiveVerse(row); }}
            onRestore={(row) => { void handleRestoreVerse(row); }}
            onSaveAuthorDescription={(row, description) => { void handleAuthorDescription(row, description); }}
            onRetry={reloadLifecycle}
          />
        ) : null}

        {shouldRenderSection(SUPPORT_SECTION.key) ? (
          <VerseSupportAccessSection
            sectionKey={SUPPORT_SECTION.key}
            title={SUPPORT_SECTION.label}
            innerRef={(node) => registerSectionRef(SUPPORT_SECTION.key, node)}
            ownedRows={ownedRows}
          />
        ) : null}

        {shouldRenderSection(JOINED_SECTION.key) ? (
          <VerseJoinedManager
            sectionKey={JOINED_SECTION.key}
            title={JOINED_SECTION.label}
            innerRef={(node) => registerSectionRef(JOINED_SECTION.key, node)}
            loading={joinedLoading}
            error={joinedError}
            joinedRows={joinedRows}
            leavingKey={leavingKey}
            onRetry={reloadJoined}
            onLeave={(row) => setLeaveTarget(row)}
            showBackerBadgeManager={showBackerBadgeManager}
            backerBadgeLoading={backerBadgeLoading}
            backerBadgeError={backerBadgeError}
            backerBadgeRows={backerBadgeRows}
            savingBackerBadge={savingBackerBadge}
            onToggleBackerBadge={(row) => {
              void handleToggleBackerBadge(row);
            }}
          />
        ) : null}

        {shouldRenderSection(BLOCKS_SECTION.key) ? (
          <BlocksSection
            sectionKey={BLOCKS_SECTION.key}
            title={BLOCKS_SECTION.label}
            innerRef={(node) => registerSectionRef(BLOCKS_SECTION.key, node)}
            loading={blocksLoading}
            loadError={blocksLoadError}
            blocks={blocks}
            restricted={restrictedUsers}
            pendingUserId={pendingUserId}
            query={query}
            searching={searching}
            searchError={searchError}
            candidate={candidate}
            onQueryChange={setQuery}
            onRetry={reloadBlocks}
            onBlock={handleAddBlock}
            onUnblock={handleRemoveBlock}
            onUnrestrict={handleRemoveRestriction}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <VerseSettingsLayout
        rootClassName={isPhone ? `is-phone-verse-settings${phoneSectionKey ? " is-phone-verse-settings-detail" : ""}` : ""}
        contentScrollerRef={contentScrollerRef}
        header={header}
        rail={isPhone && phoneSectionKey ? null : (
          <VerseSettingsRail
            sections={sections}
            activeSection={isPhone ? "" : activeSection}
            onSelect={selectVerseSettingsSection}
          />
        )}
        status={statusCard}
        footer={(
          <SettingsFooterBar
            visible={hasDirty}
            saving={saving}
            dirtyCount={dirtyCount}
            onDiscard={discardChanges}
            onSave={() => {
              void saveChanges();
            }}
          />
        )}
      >
        {content}
      </VerseSettingsLayout>

      <LeaveVerseModal
        open={!!leaveTarget}
        verse={leaveTarget}
        loading={leavingBusy}
        onClose={() => setLeaveTarget(null)}
        onConfirm={handleLeaveConfirm}
      />
    </>
  );
}
