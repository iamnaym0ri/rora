import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import SettingsErrorBanner from "../settings/components/SettingsErrorBanner.jsx";
import SettingsFooterBar from "../settings/components/SettingsFooterBar.jsx";
import BlocksSection from "./components/BlocksSection.jsx";
import LeaveVerseModal from "./components/LeaveVerseModal.jsx";
import { toastApiError } from "./components/SettingsToastErrors.jsx";
import VerseJoinedManager from "./components/VerseJoinedManager.jsx";
import VerseOverridesSection from "./components/VerseOverridesSection.jsx";
import VerseSettingsLayout from "./components/VerseSettingsLayout.jsx";
import VerseSettingsRail from "./components/VerseSettingsRail.jsx";
import VerseSystemSection from "./components/VerseSystemSection.jsx";
import useBlocks from "./hooks/useBlocks.js";
import useJoinedVerseList from "./hooks/useJoinedVerseList.js";
import useVerseRootSettings from "./hooks/useVerseRootSettings.js";
import LoadingState from "../../components/LoadingState.jsx";
import { buildVerseSystemDefaults, VERSE_SYSTEM_GROUPS } from "./lib/verseSettingsRegistry.js";
import "../main.css";

const OVERRIDES_SECTION = {
  key: "overrides",
  label: "Overrides",
};

const JOINED_SECTION = {
  key: "joined-manager",
  label: "Joined Manager",
};

const BLOCKS_SECTION = {
  key: "blocks",
  label: "Blocked Users",
};

function formatTime(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString();
}

export default function VerseSettingsPage() {
  const navigate = useNavigate();
  const {
    loading,
    saving,
    unavailable,
    loadError,
    errors,
    meta,
    draftVerseSystem,
    draftOverrides,
    dirtyVerseSystemGroups,
    dirtyOverridePatch,
    hasDirty,
    setVerseSystemField,
    saveOverrideForVerse,
    resetOverrideField,
    resetOverrideForVerse,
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
    loading: blocksLoading,
    loadError: blocksLoadError,
    blocks,
    pendingUserId,
    query,
    setQuery,
    searching,
    searchError,
    candidate,
    addBlock,
    removeBlock,
    reload: reloadBlocks,
  } = useBlocks();

  const sections = useMemo(
    () => [
      ...VERSE_SYSTEM_GROUPS.map((group) => ({ key: group.key, label: group.label })),
      OVERRIDES_SECTION,
      JOINED_SECTION,
      BLOCKS_SECTION,
    ],
    []
  );

  const [activeSection, setActiveSection] = useState(sections[0]?.key || "data");
  const sectionRefs = useRef(new Map());
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [leavingBusy, setLeavingBusy] = useState(false);

  const dirtyCount = dirtyVerseSystemGroups.length + Object.keys(dirtyOverridePatch || {}).length;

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

  const scrollToSection = useCallback((sectionKey) => {
    const node = sectionRefs.current.get(sectionKey);
    if (!node) return;
    setActiveSection(sectionKey);
    node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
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
        rootMargin: "-18% 0px -65% 0px",
        threshold: [0.12, 0.3, 0.55],
      }
    );

    for (const node of sectionRefs.current.values()) {
      observer.observe(node);
    }

    return () => observer.disconnect();
  }, [loading, loadError, unavailable]);

  const resetRecommendations = useCallback(() => {
    const defaults = buildVerseSystemDefaults().recommendations;
    for (const [fieldKey, value] of Object.entries(defaults)) {
      setVerseSystemField("recommendations", fieldKey, value);
    }
  }, [setVerseSystemField]);

  const handleLeaveConfirm = useCallback(async (verseKey) => {
    setLeavingBusy(true);
    try {
      const ok = await leaveVerse(verseKey, "left_from_main_settings");
      if (!ok) return;
      toast.success("Verse left successfully");
      setLeaveTarget(null);
      await Promise.all([reload(), reloadJoined()]);
    } catch (error) {
      toastApiError(error, "Failed to leave verse.");
    } finally {
      setLeavingBusy(false);
    }
  }, [leaveVerse, reload, reloadJoined]);

  const handleAddBlock = useCallback(async (targetUserId) => {
    try {
      const ok = await addBlock(targetUserId);
      if (ok) toast.success("User blocked");
      return ok;
    } catch (error) {
      toastApiError(error, "Failed to block user.");
      return false;
    }
  }, [addBlock]);

  const handleRemoveBlock = useCallback(async (targetUserId) => {
    try {
      const ok = await removeBlock(targetUserId);
      if (ok) toast.success("User unblocked");
      return ok;
    } catch (error) {
      toastApiError(error, "Failed to unblock user.");
      return false;
    }
  }, [removeBlock]);

  const header = (
    <div className="main-verse-root-head">
      <div className="main-verse-root-head-left">
        <button
          type="button"
          className="main-circle-btn main-settings-back-btn"
          aria-label="Back to Main"
          onClick={() => navigate("/app")}
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="main-settings-page-title">Verse Settings</h1>
          <p className="main-settings-page-subtitle">
            System-level controls for learning, recommendations, joined verse management, and blocks.
          </p>
        </div>
      </div>
      <div className="main-settings-head-status">
        <p className={`main-settings-save-state${hasDirty ? " is-dirty" : ""}`}>
          {hasDirty ? "Unsaved changes" : "Saved"}
        </p>
        <p>Schema: {meta.version || "n/a"}</p>
        <p>Last update: {formatTime(meta.updatedAt)}</p>
      </div>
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

        <VerseSystemSection
          groups={VERSE_SYSTEM_GROUPS}
          draftVerseSystem={draftVerseSystem}
          errorByKeyPath={errorByKeyPath}
          saving={saving}
          onFieldChange={setVerseSystemField}
          onResetRecommendations={resetRecommendations}
          registerSectionRef={registerSectionRef}
        />

        <VerseOverridesSection
          sectionKey={OVERRIDES_SECTION.key}
          title={OVERRIDES_SECTION.label}
          joinedRows={joinedRows}
          draftOverrides={draftOverrides}
          draftVerseSystem={draftVerseSystem}
          errorByKeyPath={errorByKeyPath}
          saving={saving}
          onSaveOverride={saveOverrideForVerse}
          onResetOverrideField={resetOverrideField}
          onResetOverride={resetOverrideForVerse}
          allowReset
          registerSectionRef={registerSectionRef}
        />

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
        />

        <BlocksSection
          sectionKey={BLOCKS_SECTION.key}
          title={BLOCKS_SECTION.label}
          innerRef={(node) => registerSectionRef(BLOCKS_SECTION.key, node)}
          loading={blocksLoading}
          loadError={blocksLoadError}
          blocks={blocks}
          pendingUserId={pendingUserId}
          query={query}
          searching={searching}
          searchError={searchError}
          candidate={candidate}
          onQueryChange={setQuery}
          onRetry={reloadBlocks}
          onBlock={handleAddBlock}
          onUnblock={handleRemoveBlock}
        />
      </>
    );
  }

  return (
    <>
      <VerseSettingsLayout
        header={header}
        rail={(
          <VerseSettingsRail
            sections={sections}
            activeSection={activeSection}
            onSelect={scrollToSection}
          />
        )}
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
