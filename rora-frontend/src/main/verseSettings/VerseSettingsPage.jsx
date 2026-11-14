import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import { useDismissLayer } from "../../platform/useDismissLayer.js";
import SettingsErrorBanner from "../settings/components/SettingsErrorBanner.jsx";
import SettingsPolicyNotice from "../settings/components/SettingsPolicyNotice.jsx";
import SettingsFooterBar from "../settings/components/SettingsFooterBar.jsx";
import { settingRestriction } from "../settings/settingRestrictions.js";
import { getMirrorField, getSectionDefinition } from "../settings/settingsRegistry.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import useKeyboardInset from "../mobile/useKeyboardInset.js";
import useFormFieldReveal from "../mobile/useFormFieldReveal.js";
import { useSwipeBack } from "../mobile/swipeGestures.js";
import LeaveVerseModal from "./components/LeaveVerseModal.jsx";
import MainSettingsHost from "./components/MainSettingsHost.jsx";
import OwnedVerseLifecycleSection from "./components/OwnedVerseLifecycleSection.jsx";
import { toastApiError } from "./components/SettingsToastErrors.jsx";
import UnsavedChangesDialog from "./components/UnsavedChangesDialog.jsx";
import VerseJoinedManager from "./components/VerseJoinedManager.jsx";
import VerseMainSettingsSection from "./components/VerseMainSettingsSection.jsx";
import VerseSettingsLayout from "./components/VerseSettingsLayout.jsx";
import VerseSettingsRail from "./components/VerseSettingsRail.jsx";
import VerseSupportAccessSection from "./components/VerseSupportAccessSection.jsx";
import VerseSystemSection from "./components/VerseSystemSection.jsx";
import useBackerBadges from "./hooks/useBackerBadges.js";
import useJoinedVerseList from "./hooks/useJoinedVerseList.js";
import useOwnedVerseLifecycle from "./hooks/useOwnedVerseLifecycle.js";
import useVerseRootSettings from "./hooks/useVerseRootSettings.js";
import { sectionLoadState, VERSE_SETTINGS_SECTIONS, wantedResources } from "./lib/sectionLoads.js";
import {
  buildVerseSystemDefaults,
  VERSE_SYSTEM_GROUPS,
} from "./lib/verseSettingsRegistry.js";
import "../main.css";

// Release 2.2.19 (owner item 19): "the settings can't even load … settings that are entirely suited for Verses should
// be moved to Verse Settings". The page no longer waits behind one gate: every section loads its own reads the first
// time it opens (lib/sectionLoads.js; on a phone, when tapped; wider, all at once but each on its own), and a failure
// shows in that section with a Retry. Default Verse, Favourite Verses, Quick Switch (not on phones) and the Verse owner
// alerts moved here from Main Settings, still saved through the Main settings endpoint (MainSettingsHost), and the
// two Platform Intelligence recommendation switches are one control each, here. Blocked Users moved to Main Settings.

const ALL_SECTION_KEYS = VERSE_SETTINGS_SECTIONS.map((section) => section.key);

const SECTION_COPY = {
  shortcuts: "Choose the Verse Rora opens into and the Verses you keep close. Predefined and self-made Verses you've joined are both listed.",
  "owner-notifications": "Inbox alerts about the Verses you run.",
};

function formatTime(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString();
}

// The Verse Settings sections a dirty Main settings section stands for, so the Save bar counts what you changed here
// ("Enable Recommendations" writes a Verse switch and its Platform Intelligence twin, and is one change).
function verseSectionsOfMainSection(sectionKey) {
  const keys = new Set();
  for (const field of getSectionDefinition(sectionKey)?.fields || []) {
    if (field.verseSection) keys.add(field.verseSection);
    if (field.mirrors) keys.add(String(field.mirrors).split(".")[1]);
  }
  return keys.size > 0 ? [...keys] : [sectionKey];
}

export default function VerseSettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isPhone } = useMobileViewport();
  const backer = user?.isBacker === true;

  const [phoneSectionKey, setPhoneSectionKey] = useState("");
  const [openedOnPhone, setOpenedOnPhone] = useState(() => new Set());
  const [activeSection, setActiveSection] = useState(ALL_SECTION_KEYS[0]);
  const openSectionKeys = isPhone ? openedOnPhone : ALL_SECTION_KEYS;
  const wanted = useMemo(() => wantedResources(openSectionKeys, { backer }), [openSectionKeys, backer]);

  const verse = useVerseRootSettings(wanted.has("verseSystem"));
  const joined = useJoinedVerseList(wanted.has("joined"));
  const lifecycle = useOwnedVerseLifecycle(wanted.has("owned"));
  const badges = useBackerBadges(wanted.has("cockpit"));

  // The Main settings fields shown here load with their first section and then stay for the visit.
  const [mainMounted, setMainMounted] = useState(false);
  const [mainModel, setMainModel] = useState(null);
  const wantsMain = wanted.has("main");
  useEffect(() => {
    if (wantsMain) setMainMounted(true);
  }, [wantsMain]);

  const rootRef = useRef(null);
  const contentScrollerRef = useRef(null);
  const sectionRefs = useRef(new Map());
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [archiveConfirmId, setArchiveConfirmId] = useState(null);
  const [leavingBusy, setLeavingBusy] = useState(false);
  const [leavePrompt, setLeavePrompt] = useState(false);

  // The author note's textarea stays above the keyboard: the page shrinks to what the keyboard leaves visible and
  // the open section scrolls the focused field into it (as the Verse creator's form does).
  const { keyboardOpen } = useKeyboardInset({ enabled: isPhone, targetRef: rootRef });
  useFormFieldReveal({ enabled: isPhone, scrollerRef: contentScrollerRef, keyboardOpen });

  const resourceStates = useMemo(() => ({
    verseSystem: {
      status: verse.status,
      error: verse.loadError || (verse.unavailable ? "Verse settings unavailable on this server." : ""),
    },
    main: !mainMounted ? { status: "idle", error: "" }
      : !mainModel || mainModel.loading ? { status: "loading", error: "" }
        : mainModel.loadError ? { status: "error", error: mainModel.loadError }
          : { status: "ready", error: "" },
    owned: lifecycle.state,
    joined: joined.state,
  }), [joined.state, lifecycle.state, mainModel, mainMounted, verse.loadError, verse.status, verse.unavailable]);

  const loadStateOf = useCallback((sectionKey) => sectionLoadState(sectionKey, resourceStates), [resourceStates]);

  const retry = useCallback((resources = []) => {
    for (const resource of resources) {
      if (resource === "verseSystem") void verse.reload();
      else if (resource === "main") void mainModel?.reload();
      else if (resource === "owned") void lifecycle.reload();
      else if (resource === "joined") void joined.reload();
    }
  }, [joined, lifecycle, mainModel, verse]);

  // ─── The Verse switches, with their Platform Intelligence twins ───────────────────────────────────────────────
  // The server ANDs Enable Recommendations with Main's `intelligence.recommendVerses` (and Show Explanations with
  // `explainRecommendations`). One control each: it shows on only when both are on, and writes both.
  const mainDraft = mainModel?.draftSettings || null;
  const mirrorValue = useCallback((groupKey, fieldKey) => {
    const mirror = getMirrorField(`verseSystem.${groupKey}.${fieldKey}`);
    if (!mirror || !mainDraft) return null;
    return { mirror, value: mainDraft?.[mirror.sectionKey]?.[mirror.field.key] !== false };
  }, [mainDraft]);

  const valueOf = useCallback((groupKey, fieldKey) => {
    const own = Boolean(verse.draftVerseSystem?.[groupKey]?.[fieldKey]);
    const twin = mirrorValue(groupKey, fieldKey);
    return twin ? own && twin.value : own;
  }, [mirrorValue, verse.draftVerseSystem]);

  const restrictionOf = useCallback((groupKey, fieldKey) => {
    const own = settingRestriction(verse.meta, `verseSystem.${groupKey}.${fieldKey}`);
    const twin = mirrorValue(groupKey, fieldKey);
    if (!twin) return own;
    const other = settingRestriction(mainModel?.meta, `${twin.mirror.sectionKey}.${twin.mirror.field.key}`);
    return {
      allowed: own.allowed ?? other.allowed,
      message: own.message || other.message,
      permits: (value) => own.permits(value) && other.permits(value),
    };
  }, [mainModel?.meta, mirrorValue, verse.meta]);

  const errorOf = useCallback((groupKey, fieldKey) => {
    const keyPath = `verseSystem.${groupKey}.${fieldKey}`;
    const own = (verse.errors || []).find((entry) => entry?.keyPath === keyPath)?.message;
    if (own) return own;
    const mirror = getMirrorField(keyPath);
    if (!mirror) return "";
    const mirrorPath = `${mirror.sectionKey}.${mirror.field.key}`;
    return (mainModel?.errors || []).find((entry) => entry?.keyPath === mirrorPath)?.message || "";
  }, [mainModel?.errors, verse.errors]);

  const setVerseSwitch = useCallback((groupKey, fieldKey, next) => {
    verse.setVerseSystemField(groupKey, fieldKey, next);
    const twin = mirrorValue(groupKey, fieldKey);
    if (twin && twin.value !== Boolean(next)) mainModel?.setFieldValue(twin.mirror.sectionKey, twin.mirror.field.key, Boolean(next));
  }, [mainModel, mirrorValue, verse]);

  const resetRecommendations = useCallback(() => {
    const defaults = buildVerseSystemDefaults().recommendations;
    for (const [fieldKey, value] of Object.entries(defaults)) {
      setVerseSwitch("recommendations", fieldKey, value);
    }
  }, [setVerseSwitch]);

  // ─── One Save bar for both documents ──────────────────────────────────────────────────────────────────────────
  const changedSections = useMemo(() => {
    const keys = new Set(verse.dirtyVerseSystemGroups);
    for (const sectionKey of mainModel?.dirtySections || []) {
      for (const key of verseSectionsOfMainSection(sectionKey)) keys.add(key);
    }
    return keys;
  }, [mainModel?.dirtySections, verse.dirtyVerseSystemGroups]);
  const dirtyCount = changedSections.size;
  const hasDirty = dirtyCount > 0;
  const saving = verse.saving || Boolean(mainModel?.saving);

  const saveAll = useCallback(async () => {
    let ok = true;
    // A change that spans both documents (Enable Recommendations and its Platform Intelligence twin) is one save:
    // one confirmation, not one per document (iMac report, 2.2.19).
    const both = verse.hasDirty && Boolean(mainModel?.hasDirty);
    if (verse.hasDirty) ok = (await verse.saveChanges({ quiet: both })) && ok;
    if (mainModel?.hasDirty) ok = (await mainModel.saveChanges({ quiet: both })) && ok;
    if (both && ok) toast.success("Saved");
    return ok;
  }, [mainModel, verse]);

  const discardAll = useCallback(() => {
    verse.discardChanges();
    mainModel?.discardChanges();
  }, [mainModel, verse]);

  // ─── Navigation: one level at a time, and never away from unsaved switches without asking ────────────────────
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
      setOpenedOnPhone((previous) => (previous.has(sectionKey) ? previous : new Set([...previous, sectionKey])));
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
  }, [isPhone]);

  const leavePage = useCallback(() => {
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
  }, [location.state?.settingsReturnTo, navigate]);

  // From an open section: back to the list (the same page, unsaved switches kept). From the list: away, unless
  // something is unsaved, which asks first.
  const handleBackToPrevious = useCallback(() => {
    if (isPhone && phoneSectionKey) {
      setPhoneSectionKey("");
      return;
    }
    if (hasDirty) {
      setLeavePrompt(true);
      return;
    }
    leavePage();
  }, [hasDirty, isPhone, leavePage, phoneSectionKey]);

  // On a phone the edge swipe does what the back button does (as Main Settings: SettingsPage).
  const settingsPageElement = useCallback(() => rootRef.current, []);
  const goBackInSettings = useSwipeBack({
    enabled: isPhone,
    element: settingsPageElement,
    onBack: handleBackToPrevious,
    stays: () => Boolean(phoneSectionKey) || hasDirty,
  });
  const onHeaderBack = useCallback(() => {
    // Asking to save is not a page change: no slide.
    if (!(isPhone && phoneSectionKey) && hasDirty) {
      setLeavePrompt(true);
      return;
    }
    goBackInSettings();
  }, [goBackInSettings, hasDirty, isPhone, phoneSectionKey]);
  // Android's system Back agrees with the swipe and the header button. Without this, Back from a section left Verse
  // Settings altogether, unsaved switches and all. A no-op on the web and on iOS (useDismissLayer).
  useDismissLayer(isPhone && (Boolean(phoneSectionKey) || hasDirty), onHeaderBack);

  const handleSaveAndLeave = useCallback(async () => {
    const ok = await saveAll();
    setLeavePrompt(false);
    if (ok) leavePage();
  }, [leavePage, saveAll]);

  const handleDiscardAndLeave = useCallback(() => {
    discardAll();
    setLeavePrompt(false);
    leavePage();
  }, [discardAll, leavePage]);

  // ─── Section actions ──────────────────────────────────────────────────────────────────────────────────────────
  const handleLeaveConfirm = useCallback(async (verseRef) => {
    setLeavingBusy(true);
    try {
      const ok = await joined.leaveVerse(verseRef, "left_from_main_settings");
      if (!ok) return;
      toast.success("Verse left successfully");
      setLeaveTarget(null);
      // Leaving can clear the Verse from your default and favourites, and from the backer badge rows.
      await Promise.all([mainModel?.reload(), backer ? badges.reload() : null]);
    } catch (error) {
      toastApiError(error, "Failed to leave verse.");
    } finally {
      setLeavingBusy(false);
    }
  }, [backer, badges, joined, mainModel]);

  // An archived Verse leaves the joined list and a restored one returns, so Join Manager is refreshed if it was read.
  const refreshJoinedAfterLifecycle = useCallback(() => {
    if (joined.loaded) void joined.reload();
  }, [joined]);

  const handleArchiveVerse = useCallback(async (row) => {
    try {
      await lifecycle.archiveVerse(row.verseId);
      setArchiveConfirmId(null);
      toast.success(`${row.name} archived`);
      refreshJoinedAfterLifecycle();
    } catch (error) {
      toastApiError(error, "Failed to archive this Verse.");
    }
  }, [lifecycle, refreshJoinedAfterLifecycle]);

  const handleRestoreVerse = useCallback(async (row) => {
    try {
      await lifecycle.restoreVerse(row.verseId);
      toast.success(`${row.name} restored`);
      refreshJoinedAfterLifecycle();
    } catch (error) {
      toastApiError(error, "Failed to restore this Verse.");
    }
  }, [lifecycle, refreshJoinedAfterLifecycle]);

  const handleAuthorDescription = useCallback(async (row, description) => {
    try {
      await lifecycle.updateAuthorDescription(row.verseId, description);
      toast.success(description ? `Author note saved for ${row.name}.` : `Author note removed from ${row.name}.`);
    } catch (error) {
      toastApiError(error, "Failed to update the Verse author note.");
    }
  }, [lifecycle]);

  const ownedVerseIds = useMemo(() => (
    lifecycle.state.status === "ready"
      ? new Set([...lifecycle.ownedRows, ...lifecycle.archivedRows].map((row) => row.verseId))
      : null
  ), [lifecycle.archivedRows, lifecycle.ownedRows, lifecycle.state.status]);

  // ─── Render ───────────────────────────────────────────────────────────────────────────────────────────────────
  const phoneSectionTitle = useMemo(() => (
    VERSE_SETTINGS_SECTIONS.find((section) => section.key === phoneSectionKey)?.label || "Verse Settings"
  ), [phoneSectionKey]);

  const shouldRenderSection = (sectionKey) => !isPhone || phoneSectionKey === sectionKey;

  const header = (
    <div className="main-verse-root-head">
      <div className="main-verse-root-head-left">
        <button
          type="button"
          className="main-circle-btn main-settings-back-btn"
          aria-label={isPhone && phoneSectionKey ? "Back to Verse settings" : "Back to Main"}
          onClick={onHeaderBack}
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="main-settings-page-title">{isPhone && phoneSectionKey ? phoneSectionTitle : "Verse Settings"}</h1>
          <p className="main-settings-page-subtitle">
            How Verses learn and recommend, your Verse shortcuts, the Verses you&apos;ve joined, and the Verses you run.
          </p>
        </div>
      </div>
      <div className="main-settings-head-status">
        <p>Last update: {formatTime(verse.meta.updatedAt)}</p>
      </div>
    </div>
  );

  const count = (state, rows) => (state.status === "ready" ? rows.length : "—");
  const statusCard = (
    <div className="main-settings-status-card">
      <h3>Status</h3>
      <p>
        <span>Schema version</span>
        <strong>{verse.meta.version || 1}</strong>
      </p>
      <p>
        <span>System controls</span>
        <strong>{VERSE_SYSTEM_GROUPS.reduce((total, group) => total + group.fields.length, 0)}</strong>
      </p>
      <p>
        <span>Joined verses</span>
        <strong>{count(joined.state, joined.joinedRows)}</strong>
      </p>
      <p>
        <span>Verses you own</span>
        <strong>{count(lifecycle.state, lifecycle.ownedRows)}</strong>
      </p>
      <p>
        <span>Archived</span>
        <strong>{count(lifecycle.state, lifecycle.archivedRows)}</strong>
      </p>
      <small>Verse settings stays visually aligned with main settings while keeping verse-specific controls separate.</small>
    </div>
  );

  const renderSection = (section) => {
    const loadState = loadStateOf(section.key);
    const innerRef = (node) => registerSectionRef(section.key, node);
    switch (section.key) {
      case "data":
      case "recommendations":
        return (
          <VerseSystemSection
            key={section.key}
            group={VERSE_SYSTEM_GROUPS.find((group) => group.key === section.key)}
            loadState={loadState}
            onRetry={retry}
            valueOf={valueOf}
            restrictionOf={restrictionOf}
            errorOf={errorOf}
            saving={saving}
            onFieldChange={setVerseSwitch}
            onResetRecommendations={resetRecommendations}
            innerRef={innerRef}
          />
        );
      case "shortcuts":
      case "owner-notifications":
        return (
          <VerseMainSettingsSection
            key={section.key}
            sectionKey={section.key}
            title={section.label}
            description={SECTION_COPY[section.key]}
            innerRef={innerRef}
            loadState={loadState}
            onRetry={retry}
            model={mainModel}
            isPhone={isPhone}
            note={section.key === "owner-notifications" && lifecycle.state.status === "ready"
              && lifecycle.ownedRows.length === 0 && lifecycle.archivedRows.length === 0
              ? "You don't run a Verse yet, so these have nothing to report. They apply to Verses you create; predefined Verses, like Aesthetic, have no owner."
              : ""}
          />
        );
      case "joined-manager":
        return (
          <VerseJoinedManager
            key={section.key}
            sectionKey={section.key}
            title={section.label}
            innerRef={innerRef}
            loadState={loadState}
            onRetry={retry}
            joinedRows={joined.joinedRows}
            leavingKey={joined.leavingKey}
            ownedVerseIds={ownedVerseIds}
            ownedLoading={lifecycle.loading}
            onOpenYourVerses={() => selectVerseSettingsSection("verse-lifecycle")}
            onLeave={(row) => setLeaveTarget(row)}
            backer={backer ? badges : null}
          />
        );
      case "verse-lifecycle":
        return (
          <OwnedVerseLifecycleSection
            key={section.key}
            sectionKey={section.key}
            title={section.label}
            innerRef={innerRef}
            loadState={loadState}
            refreshError={lifecycle.refreshError}
            ownedRows={lifecycle.ownedRows}
            archivedRows={lifecycle.archivedRows}
            busyVerseId={lifecycle.busyVerseId}
            confirmingVerseId={archiveConfirmId}
            onRequestArchive={(row) => setArchiveConfirmId(row.verseId)}
            onCancelArchive={() => setArchiveConfirmId(null)}
            onConfirmArchive={(row) => { void handleArchiveVerse(row); }}
            onRestore={(row) => { void handleRestoreVerse(row); }}
            onSaveAuthorDescription={(row, description) => { void handleAuthorDescription(row, description); }}
            onRetry={() => { void lifecycle.reload(); }}
          />
        );
      case "support-access":
        return (
          <VerseSupportAccessSection
            key={section.key}
            sectionKey={section.key}
            title={section.label}
            innerRef={innerRef}
            loadState={loadState}
            onRetry={retry}
            ownedRows={lifecycle.ownedRows}
          />
        );
      default:
        return null;
    }
  };

  const bannerErrors = [...(verse.errors || []), ...(mainModel?.errors || [])];
  const content = (
    <>
      <SettingsErrorBanner errors={bannerErrors} />
      <SettingsPolicyNotice meta={verse.meta} hasDirty={verse.hasDirty} saving={verse.saving} onReload={verse.reload} />
      {mainModel ? (
        <SettingsPolicyNotice meta={mainModel.meta} hasDirty={mainModel.hasDirty} saving={mainModel.saving} onReload={mainModel.reload} />
      ) : null}
      {VERSE_SETTINGS_SECTIONS.filter((section) => shouldRenderSection(section.key)).map(renderSection)}
    </>
  );

  return (
    <>
      {mainMounted ? <MainSettingsHost user={user} onModel={setMainModel} /> : null}
      <VerseSettingsLayout
        rootRef={rootRef}
        rootClassName={isPhone ? `is-phone-verse-settings${phoneSectionKey ? " is-phone-verse-settings-detail" : ""}` : ""}
        contentScrollerRef={contentScrollerRef}
        header={header}
        rail={isPhone && phoneSectionKey ? null : (
          <VerseSettingsRail
            sections={VERSE_SETTINGS_SECTIONS}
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
            onDiscard={discardAll}
            onSave={() => {
              void saveAll();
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

      <UnsavedChangesDialog
        open={leavePrompt}
        saving={saving}
        count={dirtyCount}
        onKeepEditing={() => setLeavePrompt(false)}
        onDiscard={handleDiscardAndLeave}
        onSave={() => { void handleSaveAndLeave(); }}
      />
    </>
  );
}
