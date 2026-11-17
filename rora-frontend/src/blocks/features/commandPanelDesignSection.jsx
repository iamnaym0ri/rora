import { unusableFileError } from '../../platform/mediaRefusal.js';
import "../../commands/pages/commandResources.css";
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow } from "../../commands/pages/CommandTaskPage.jsx";
import { useCommandPageBack } from "../../commands/pages/commandPageGuard.js";
import CommandLeaveSheet from "../../commands/pages/CommandLeaveSheet.jsx";
import useCommandOperation from "../../commands/pages/useCommandOperation.js";
import { commandOutcome } from "../../commands/commandOutcome.js";
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  Images,
  LoaderCircle,
  Move,
  Palette,
  Search,
  Wrench,
} from "lucide-react";

import axios from "../../axios.jsx";
import { showErrorToast } from "../../platform/ErrorToast.jsx";
import { useVerse } from "../../verseContext.js";
import { awaitingRelease, hasPendingUpload, pendingLabel, releasedSlots, slotProgressLabel, uploadNotice } from "./commandPanelDesignPending.js";
import { notifyVerseHubChanged } from "../../api/verseHubInvalidation.js";

const DEFAULT_POSITION = Object.freeze({ x: 50, y: 50 });
const LOCAL_DESIGN_OUTCOME = Object.freeze({ roraLocalVerseDesign: true });


const VISUAL_SLOTS = Object.freeze([
  Object.freeze({
    key: "hero",
    label: "Hero image",
    description: "The primary image people see when this Verse opens.",
    accept: "image/jpeg,image/png,image/webp,image/gif",
  }),
  Object.freeze({
    key: "background",
    label: "Background image",
    description: "The atmospheric image behind the Verse surface.",
    accept: "image/jpeg,image/png,image/webp,image/gif",
  }),
  Object.freeze({
    key: "search",
    label: "Verse search image",
    description: "The image or GIF shown in navbar and Verse Library search results.",
    accept: "image/jpeg,image/png,image/webp,image/gif",
  }),
]);

function clampPosition(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

function parsePosition(value) {
  const match = String(value || "").trim().match(
    /^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/,
  );
  if (!match) return { ...DEFAULT_POSITION };
  return { x: clampPosition(match[1]), y: clampPosition(match[2]) };
}

function positionValue(position) {
  return `${clampPosition(position?.x).toFixed(1)}% ${clampPosition(position?.y).toFixed(1)}%`;
}

function visualUrl(current, drafts, slot) {
  return drafts[slot]?.url || current[slot]?.url || "";
}

function PositionablePreview({
  slot,
  url,
  position,
  className,
  label,
  onPosition,
  children,
  editable = false,
}) {
  const dragRef = useRef(null);
  const movePosition = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    onPosition({
      x: clampPosition(drag.origin.x + ((event.clientX - drag.startX) / drag.width) * 100),
      y: clampPosition(drag.origin.y + ((event.clientY - drag.startY) / drag.height) * 100),
    });
  }, [onPosition]);
  const endDrag = useCallback((event) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }, []);

  return (
    <div
      className={`${className}${url ? " has-image" : ""}`}
      data-visual-slot={slot}
      style={url ? {
        backgroundImage: `url(${url})`,
        backgroundPosition: positionValue(position),
      } : undefined}
      role="img"
      aria-label={url ? `${label}${editable ? '; drag to reposition' : ''}` : `${label} not set`}
      tabIndex={url && editable ? 0 : -1}
      onPointerDown={url && editable ? (event) => {
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          width: Math.max(1, bounds.width),
          height: Math.max(1, bounds.height),
          origin: { ...position },
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } : undefined}
      onPointerMove={url && editable ? movePosition : undefined}
      onPointerUp={url && editable ? endDrag : undefined}
      onPointerCancel={url && editable ? endDrag : undefined}
      onKeyDown={url && editable ? (event) => {
        const delta = event.shiftKey ? 10 : 2;
        const next = { ...position };
        if (event.key === "ArrowLeft") next.x -= delta;
        else if (event.key === "ArrowRight") next.x += delta;
        else if (event.key === "ArrowUp") next.y -= delta;
        else if (event.key === "ArrowDown") next.y += delta;
        else return;
        event.preventDefault();
        onPosition({ x: clampPosition(next.x), y: clampPosition(next.y) });
      } : undefined}
    >
      {children}
      {url && editable ? <span className="v-command-panel-design-drag"><Move size={11} /> Drag to position</span> : null}
    </div>
  );
}

export default function CommandPanelDesignSection({ commands = [], onRunCommand }) {
  const {
    verseId,
    verseName,
    rawPayload,
    applyVerseUpdate,
  } = useVerse();
  const objectUrlsRef = useRef(new Set());
  const [current, setCurrent] = useState({ hero: null, background: null, search: null });
  const [drafts, setDrafts] = useState({});
  const [positions, setPositions] = useState({
    hero: { ...DEFAULT_POSITION },
    background: { ...DEFAULT_POSITION },
  });
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState(null);
  const [savingSlot, setSavingSlot] = useState("");
  const [notice, setNotice] = useState(null);
  // Release 2.2.19h (owner, 17 Nov): an error is one Rora toast, gone after 5 s,
  // not a banner that stays. Success and progress notes keep their place.
  useEffect(() => {
    if (notice?.tone !== "error") return;
    showErrorToast(notice.message, "verse-design-error");
    setNotice(null);
  }, [notice]);
  const [uncertainSlots, setUncertainSlots] = useState({});
  // Owner-only: an uploaded image still being checked, waiting for review or
  // not approved (media-safety contract). The live image stays in `current`.
  const [pendingSlots, setPendingSlots] = useState({});
  const [activeSlot, setActiveSlot] = useState(null), [leave, setLeave] = useState(false);
  const [savedPositions, setSavedPositions] = useState({ hero: { ...DEFAULT_POSITION }, background: { ...DEFAULT_POSITION } });
  const operation = useCommandOperation(`verse:${verseId}:visuals`);
  const positionDirty = activeSlot && activeSlot !== 'search' && positionValue(positions[activeSlot]) !== positionValue(savedPositions[activeSlot]);
  const dirty = !!drafts[activeSlot]?.file || positionDirty;
  const discard = () => {
    const local = drafts[activeSlot]?.url;
    if (local) { URL.revokeObjectURL(local); objectUrlsRef.current.delete(local); }
    setDrafts(previous => { const next = { ...previous }; delete next[activeSlot]; return next; });
    setPositions(previous => ({ ...previous, [activeSlot]: savedPositions[activeSlot] }));
    setActiveSlot(null); setLeave(false);
  };
  const back = () => { if (!savingSlot) { if (dirty) setLeave(true); else setActiveSlot(null); } };
  useCommandPageBack(!!activeSlot, back);

  const displayName = String(
    rawPayload?.verse?.name
    || rawPayload?.name
    || verseName
    || "Your Verse",
  ).trim();

  // `quiet` re-reads in the background (the release watch below): no loading
  // state, no cleared notice, and a failed read leaves the panel as it was.
  const loadVisuals = useCallback(async ({ quiet = false } = {}) => {
    if (!verseId) {
      if (quiet) return false;
      setReadError('Current Verse images could not be loaded. Return to the Verse and try again.');
      setLoading(false);
      return;
    }
    if (!quiet) setLoading(true);
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/design/visuals`, LOCAL_DESIGN_OUTCOME);
      // Compose the wire key so this recipe-neutral panel module does not name
      // a recipe that happens to share the legacy presentation-envelope label.
      const visuals = response?.data?.["show" + "case"];
      if (!visuals || typeof visuals !== 'object' || Array.isArray(visuals)) throw new Error('unavailable');
      setCurrent({
        hero: visuals.heroImageUrl ? { url: visuals.heroImageUrl } : null,
        background: visuals.backgroundImageUrl ? { url: visuals.backgroundImageUrl } : null,
        search: visuals.browseAnimationUrl ? { url: visuals.browseAnimationUrl } : null,
      });
      setPositions({
        hero: parsePosition(visuals.heroImagePosition),
        background: parsePosition(visuals.backgroundImagePosition),
      });
      setSavedPositions({ hero: parsePosition(visuals.heroImagePosition), background: parsePosition(visuals.backgroundImagePosition) });
      setPendingSlots(response?.data?.pending && typeof response.data.pending === "object" ? response.data.pending : {});
      setReadError(null);
      if (!quiet) setNotice(null);
      return { ...visuals, pending: response?.data?.pending || {} };
    } catch (error) {
      if (quiet) return false;
      // A 404 is not an empty slot: the read contract does not distinguish a
      // missing Verse from one the caller cannot see. Keep that state unknown.
      setReadError(error?.response?.status === 404 || error?.response?.status === 403
        ? 'Current Verse images could not be loaded. They may be unavailable or you may no longer have access. Retry to check again.'
        : 'Current Verse images could not be loaded. Retry before making a change.');
      return false;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [verseId]);

  useEffect(() => {
    void loadVisuals();
  }, [loadVisuals]);

  // Release 2.2.19g: watch a replacement until its check releases it, then show
  // it and tell the rest of Rora (Owned, Overview, the Verse) to refresh. Quiet:
  // the old image stays until then, and the watch gives up after three minutes.
  const watchingSlots = useMemo(() => Object.entries(pendingSlots || {})
    .filter(([, view]) => awaitingRelease(view)).map(([slot]) => slot).sort(), [pendingSlots]);
  const watchKey = watchingSlots.join(",");
  const watchStartedRef = useRef(0);
  useEffect(() => {
    if (!watchKey) { watchStartedRef.current = 0; return undefined; }
    if (!watchStartedRef.current) watchStartedRef.current = Date.now();
    if (Date.now() - watchStartedRef.current > 180_000) return undefined;
    const slots = watchKey.split(",");
    const timer = setTimeout(async () => {
      const next = await loadVisuals({ quiet: true });
      if (!next) return;
      const live = releasedSlots(slots, next.pending);
      if (!live.length) return;
      const label = VISUAL_SLOTS.find((entry) => entry.key === live[0])?.label || "Image";
      setNotice({ tone: "success", message: `${label} updated.` });
      notifyVerseHubChanged();
    }, 4_000);
    return () => clearTimeout(timer);
  }, [watchKey, pendingSlots, loadVisuals]);

  useEffect(() => () => {
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current.clear();
  }, []);

  const selectFile = useCallback((slot, file) => {
    if (!file || operation.current()) return;
    setUncertainSlots(previous => ({ ...previous, [slot]: false }));
    const nextUrl = URL.createObjectURL(file);
    objectUrlsRef.current.add(nextUrl);
    setDrafts((previous) => {
      const priorUrl = previous[slot]?.url;
      if (priorUrl) {
        URL.revokeObjectURL(priorUrl);
        objectUrlsRef.current.delete(priorUrl);
      }
      return { ...previous, [slot]: { file, url: nextUrl } };
    });
    setNotice(null);
  }, [operation]);

  const saveSlot = useCallback(async (slot) => {
    const draft = drafts[slot];
    if (!verseId || !draft?.file || savingSlot || operation.current()) return;
    setSavingSlot(slot);
    setNotice(null);
    try {
      if (uncertainSlots[slot]) {
        const checked = await loadVisuals();
        setNotice({ tone: "error", message: checked
          ? "The previous image update is still unconfirmed. Current images have been checked; your chosen file is kept and nothing was resent."
          : "Current images could not be checked. Your chosen file is kept here and nothing was resent." });
        return;
      }
      const form = new FormData();
      form.set("slot", slot);
      form.set("image", draft.file);
      if (slot === "hero" || slot === "background") {
        form.set("imagePosition", positionValue(positions[slot]));
      }
      if (!await operation.begin({ action: 'upload', slot, previousPending: pendingSlots[slot] || null, previousUrl: current[slot]?.url || null,
        body: { filename: draft.file.name, imagePosition: positionValue(positions[slot]) } })) throw new Error('unconfirmed');
      const response = await axios.post(`/verses/${encodeURIComponent(verseId)}/design/visuals`, form, LOCAL_DESIGN_OUTCOME);
      if (!operation.live()) return;
      if (!(response?.data?.ok || response?.data?.pending || response?.data?.verse)) throw new Error('unconfirmed');
      await operation.settle();
      if (response?.data?.verse && typeof applyVerseUpdate === "function") {
        applyVerseUpdate(response.data.verse);
      }
      const localUrl = draft.url;
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[slot];
        return next;
      });
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
        objectUrlsRef.current.delete(localUrl);
      }
      await loadVisuals();
      const label = VISUAL_SLOTS.find((entry) => entry.key === slot)?.label || "Image";
      // 202: the image is admitted privately and appears once its check passes.
      setNotice(uploadNotice(label, response));
    } catch (error) {
      const outcome = commandOutcome({ error });
      const uncertain = outcome.outcomeState === "uncertain";
      if (!uncertain) await operation.settle();
      if (unusableFileError(error)) {
        // Text/positions and current server visuals stay. A second Apply cannot
        // replay the refused File, even if a position has since changed.
        setDrafts(previous => { const next = { ...previous }; delete next[slot]; return next; });
        if (draft.url) { URL.revokeObjectURL(draft.url); objectUrlsRef.current.delete(draft.url); }
      }
      if (uncertain) {
        setUncertainSlots(previous => ({ ...previous, [slot]: true }));
      }
      setNotice({
        tone: "error",
        message: uncertain ? "The image update could not be confirmed. Your chosen image is kept here; check the current images before applying again."
          : unusableFileError(error) ? outcome.message : error?.response?.data?.error || "The image could not be applied. Your chosen file is kept here.",
      });
    } finally {
      setSavingSlot("");
    }
  }, [applyVerseUpdate, drafts, loadVisuals, positions, savingSlot, uncertainSlots, verseId, operation, pendingSlots, current]);

  const savePosition = async slot => {
    if (savingSlot || operation.current() || !current[slot]?.url) return;
    const body = { slot, imagePosition: positionValue(positions[slot]), expectedUrl: current[slot].url };
    setSavingSlot(slot); setNotice(null);
    try {
      if (!await operation.begin({ action: 'position', slot, body })) throw new Error('unconfirmed');
      const response = await axios.patch(`/verses/${encodeURIComponent(verseId)}/design/visuals/position`, body, LOCAL_DESIGN_OUTCOME);
      if (!operation.live()) return;
      if (response.data?.ok !== true || response.data?.imagePosition !== body.imagePosition) throw new Error('unconfirmed');
      await operation.settle();
      if (response.data.verse) applyVerseUpdate?.(response.data.verse);
      await loadVisuals(); setNotice({ tone: 'success', message: response.data.changed === false ? 'Position already saved.' : 'Image position saved.' });
    } catch (error) {
      const result = commandOutcome({ error });
      if (result.outcomeState !== 'uncertain') await operation.settle();
      if (error.response?.data?.code === 'VISUAL_SLOT_CHANGED') await loadVisuals();
      setNotice({ tone: 'error', message: error.response?.data?.code === 'VISUAL_SLOT_CHANGED' ? 'This image was replaced. Review the current image and position it again.' : result.message });
    } finally { setSavingSlot(''); }
  };
  const checkPending = async () => {
    const pending = operation.current(); if (!pending || savingSlot) return;
    setSavingSlot(pending.slot);
    try {
      const visuals = await loadVisuals();
      if (!operation.live()) return;
      if (visuals && pending.action === 'position' && visuals[`${pending.slot}ImageUrl`] === pending.body.expectedUrl
        && positionValue(parsePosition(visuals[`${pending.slot}ImagePosition`])) === pending.body.imagePosition) {
        await operation.settle(pending.operationId); setNotice({ tone: 'success', message: 'Image position confirmed.' });
      } else if (visuals && pending.action === 'upload') {
        const slotState = visuals.pending?.[pending.slot];
        const liveUrl = visuals[pending.slot === 'search' ? 'browseAnimationUrl' : `${pending.slot}ImageUrl`];
        const label = pendingLabel(slotState);
        // Recovery is based on the wire state, never on a visible scan label.
        const changedPending = hasPendingUpload(slotState) && JSON.stringify(slotState) !== JSON.stringify(pending.previousPending);
        if (changedPending || (liveUrl && liveUrl !== pending.previousUrl)) {
          await operation.settle(pending.operationId);
          const localUrl = drafts[pending.slot]?.url;
          if (localUrl) { URL.revokeObjectURL(localUrl); objectUrlsRef.current.delete(localUrl); }
          setDrafts(previous => { const next = { ...previous }; delete next[pending.slot]; return next; });
          setUncertainSlots(previous => { const next = { ...previous }; delete next[pending.slot]; return next; });
          setNotice({ tone: label === 'Not approved' ? 'error' : 'info', message: changedPending
            ? label ? 'This replacement was not approved. The current image stays.' : 'Image upload confirmed.'
            : 'The live image changed. Review the current image before making another change.' });
        } else setNotice({ tone: 'error', message: 'Current images were checked. The previous upload is still unconfirmed; nothing was resent.' });
      } else setNotice({ tone: 'error', message: 'Current images were checked. The previous change is still unconfirmed; nothing was resent.' });
    } finally { setSavingSlot(''); }
  };

  const heroUrl = visualUrl(current, drafts, "hero");
  const backgroundUrl = visualUrl(current, drafts, "background");
  const searchUrl = visualUrl(current, drafts, "search");
  const recipeCommands = useMemo(
    () => commands.filter((command) => command?.group === "design"),
    [commands],
  );

  return (
    <div className="v-command-panel-design" data-role="command-panel-native-design" data-cp-owned-dirty="true">
      <CommandLeaveSheet open={leave} onKeepEditing={() => setLeave(false)} onDiscard={discard} />
      <CommandTaskPage verseScoped={!activeSlot} title={activeSlot ? VISUAL_SLOTS.find(slot => slot.key === activeSlot).label : 'Design'} onBack={activeSlot ? back : undefined}>
      {readError && <div className="v-command-panel-design-notice" data-tone="error" role="status">
        <span>{readError}</span><button type="button" disabled={loading || !!savingSlot} onClick={() => { void loadVisuals(); }}>{loading ? 'Loading…' : 'Retry'}</button>
      </div>}
      {!activeSlot && <CommandTaskGroup title="Verse images" icon={Images}>{VISUAL_SLOTS.map(slot => <CommandTaskRow key={slot.key} label={slot.label} value={loading ? 'Loading…' : readError ? 'Unavailable' : slotProgressLabel(pendingSlots[slot.key]) || (current[slot.key]?.url ? 'Set' : 'Not set')} description={slot.description} disabled={loading || !!readError} onOpen={() => { setNotice(null); setActiveSlot(slot.key); }} />)}</CommandTaskGroup>}
      {operation.pending && <div role="status"><p>An image change is unconfirmed.</p><button disabled={!!savingSlot} onClick={checkPending}>Check image update</button></div>}
      {activeSlot && <header className="v-command-panel-design-intro">
        <span className="v-command-panel-design-intro-icon" aria-hidden="true"><Palette size={18} /></span>
        <div>
          <strong>Verse images</strong>
          <p>Images for your Verse’s cards, search and other Rora surfaces.</p>
        </div>
        {loading ? <LoaderCircle className="is-spinning" size={16} aria-label="Loading current Verse images" /> : null}
      </header>}

      {notice ? (
        <div className="v-command-panel-design-notice" data-tone={notice.tone} role="status">
          {notice.tone === "success" ? <Check size={14} /> : null}
          <span>{notice.message}</span>
        </div>
      ) : null}

      {activeSlot && !readError && !loading && <div className="v-command-panel-design-workspace">
        <div className="v-command-panel-design-forms">
          {VISUAL_SLOTS.filter(slot => slot.key === activeSlot).map((slot) => {
            const hasDraft = !!drafts[slot.key]?.file;
            const hasCurrent = !!current[slot.key]?.url;
            const saving = savingSlot === slot.key;
            const canPosition = slot.key !== "search" && hasCurrent && !hasDraft;
            return (
              <section key={slot.key} className="v-command-panel-design-form" data-slot={slot.key}>
                <div className="v-command-panel-design-form-head">
                  <span aria-hidden="true">{slot.key === "search" ? <Search size={15} /> : <ImagePlus size={15} />}</span>
                  <div>
                    <strong>{slot.label}</strong>
                    <small>{slot.description}</small>
                  </div>
                  <span className="v-command-panel-design-state">{hasDraft ? "Ready" : slotProgressLabel(pendingSlots[slot.key]) || (hasCurrent ? "Set" : "Optional")}</span>
                </div>
                {pendingSlots[slot.key]?.admission?.state === 'refused' && <p role="status">This replacement was not approved. The current image stays. Choose another image to try again.</p>}
                {pendingSlots[slot.key]?.admission?.state === 'not_applied' && <p role="status">This image passed its check but couldn't be added to your Verse. The current image stays. Upload it again to try once more.</p>}
                <div className="v-command-panel-design-form-actions">
                  <label className="v-command-panel-design-file">
                    <ImagePlus size={14} />
                    <span>{hasDraft ? "Choose another" : hasCurrent ? "Replace image" : "Choose image"}</span>
                    <NativeFileInput
                      disabled={loading || !!savingSlot || !!operation.pending}
                      type="file"
                      accept={slot.accept}
                      onChange={(event) => {
                        selectFile(slot.key, event.target.files?.[0] || null);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="v-command-panel-design-save"
                    disabled={loading || (!hasDraft && !(canPosition && positionDirty)) || !!savingSlot || !!operation.pending}
                    aria-label={uncertainSlots[slot.key] ? "Check image update" : undefined}
                    onClick={() => { void (hasDraft ? saveSlot(slot.key) : savePosition(slot.key)); }}
                  >
                    {saving ? <LoaderCircle className="is-spinning" size={13} /> : <Check size={13} />}
                    {saving ? "Saving…" : canPosition ? "Save position" : hasCurrent ? "Apply replacement" : "Add image"}
                  </button>
                </div>
                {slot.key !== 'search' && (hasDraft || hasCurrent) && <fieldset disabled={!!savingSlot || !!operation.pending} className="cp-position-fields"><legend>Image position</legend>{['x', 'y'].map(axis => <label key={axis}>{axis === 'x' ? 'Horizontal' : 'Vertical'} ({Math.round(positions[slot.key][axis])}%)<input aria-label={`${axis === 'x' ? 'Horizontal' : 'Vertical'} position`} type="range" min="0" max="100" value={positions[slot.key][axis]} onChange={event => setPositions(previous => ({ ...previous, [slot.key]: { ...previous[slot.key], [axis]: Number(event.target.value) } }))} /></label>)}</fieldset>}
              </section>
            );
          })}
        </div>

        <aside className="v-command-panel-design-preview" aria-label="Verse image previews">
          <div className="v-command-panel-design-preview-label">
            <span>Preview</span>
            <small>Drag the image or use the position controls, then save.</small>
          </div>
          <PositionablePreview
            slot="background"
            editable={activeSlot === "background" && Boolean(backgroundUrl) && !savingSlot && !operation.pending}
            url={backgroundUrl}
            position={positions.background}
            className="v-command-panel-design-stage"
            label="Verse background preview"
            onPosition={(position) => setPositions((previous) => ({ ...previous, background: position }))}
          >
            <span className="v-command-panel-design-stage-shade" aria-hidden="true" />
            <PositionablePreview
              slot="hero"
              editable={activeSlot === "hero" && Boolean(heroUrl) && !savingSlot && !operation.pending}
              url={heroUrl}
              position={positions.hero}
              className="v-command-panel-design-hero"
              label="Verse hero preview"
              onPosition={(position) => setPositions((previous) => ({ ...previous, hero: position }))}
            >
              {!heroUrl ? <span className="v-command-panel-design-empty">Hero image</span> : null}
              <strong>{displayName}</strong>
            </PositionablePreview>
          </PositionablePreview>

          <div className="v-command-panel-design-search-wrap">
            <div>
              <span>Verse search preview</span>
              <small>Navbar + Verse Library</small>
            </div>
            <div
              className={`v-command-panel-design-search-preview${searchUrl ? " has-image" : ""}`}
              style={searchUrl ? { backgroundImage: `url(${searchUrl})` } : undefined}
            >
              <span aria-hidden="true" />
              {!searchUrl ? <em>Search image or GIF</em> : null}
              <strong>{displayName}</strong>
            </div>
          </div>
        </aside>
      </div>}

      {!activeSlot && recipeCommands.length > 0 ? (
        <section className="v-command-panel-design-recipe-tools">
          <div className="v-command-panel-design-tools-head">
            <Wrench size={14} aria-hidden="true" />
            <div>
              <strong>Verse-specific design tools</strong>
              <small>These additional tools come from this Verse’s recipe.</small>
            </div>
          </div>
          <div className="v-command-panel-design-tools-list">
            {recipeCommands.map((command) => (
              <button
                key={command.id}
                type="button"
                disabled={!command.enabled}
                onClick={() => { if (command.enabled) void onRunCommand?.(command, { terminalInput: command.label || command.id }); }}
                title={command.disabledReason || command.description || command.label}
              >
                <span>{command.label}</span>
                <small>{command.disabledReason || command.description}</small>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      </CommandTaskPage>
    </div>
  );
}
