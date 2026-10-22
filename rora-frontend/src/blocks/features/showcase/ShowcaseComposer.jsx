import { useDurableDraft } from '../../../platform/useDurableDraft.js';
import { recoveryOwner, recoveryStore } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
// SHOWCASE — Work Composer (gallery_showcase.showcase_wall).
//
// Publishes and edits a Work through the canonical Showcase routes:
//
//   POST   /verses/:id/showcase/media          stage the image in Resource Core
//   POST   /verses/:id/showcase/works          publish (idempotent)
//   PATCH  /verses/:id/showcase/works/:workId  edit (idempotent + CAS)
//
// The image is a Resource, not a URL. It is staged first, so the bytes exist
// under the owner's control before any Work does; if the save then fails, the
// draft survives untouched and a retry reuses the SAME staged Resource and the
// SAME idempotency key. An ambiguous create is checked without a resend until
// the B6 backend receipt is deployed. Closing retains the draft and upload.
//
// Progressive disclosure keeps the form from reading like a tax form:
// Primary → Secondary → Advanced.

import { useEffect, useMemo, useRef, useState } from "react";
import { X, Check, Loader2, Star, ImagePlus, ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import { reconcileShowcaseSave, showcaseSaveOutcome, showcaseDefiniteFailure, showcaseFailureNotice } from './showcaseOperations.js';
import { workImageSrc } from "./showcaseImage.js";

const VISIBILITY = [
  { value: "public", label: "Public", hint: "Anyone with the link" },
  { value: "members", label: "Members", hint: "Verse members only" },
  { value: "private", label: "Private", hint: "Only you" },
];

const LIMITS = {
  title: 200, statement: 1200, medium: 120, year: 20, series: 120, credits: 500,
  client: 120, location: 120, dimensions: 120, processNote: 1200,
};

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

export default function ShowcaseComposer({
  verseId,
  mode = "create",
  seedWork = null,
  draft: initialDraft,
  resources = [],
  actions,
  newIdempotencyKey,
  onCancel,
  onSaved,
}) {
  const isEdit = mode === "edit" && seedWork?.id;

  const [saved, setSaved, recovery] = useDurableDraft(verseId ? `showcase:1:${verseId}:${seedWork?.id || 'new'}` : null, {
    draft: initialDraft, attemptId: newIdempotencyKey(), uploadId: newIdempotencyKey(), stagedMedia: null, missingFile: '', attempt: null,
  }, { storageType: value => value.attempt ? 'mutation' : 'draft' });
  const draft = saved.draft;
  const setDraft = next => setSaved(old => ({ ...old, draft: typeof next === 'function' ? next(old.draft) : next }));
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The draft a refusal was for: Save waits until it changes.
  const [refusedKey, setRefusedKey] = useState(null);
  const stagedMedia = saved.stagedMedia;
  const setStagedMedia = media => setSaved(old => ({ ...old, stagedMedia: media ? { resourceId: media.resourceId } : null }));

  // One idempotency coordinate per composer session. A failed save keeps it, so
  // a retry is the SAME attempt rather than a new one.
  const attemptRef = useRef(null);
  if (attemptRef.current === null) attemptRef.current = saved.attemptId;
  const uploadKeyRef = useRef(null);
  if (uploadKeyRef.current === null) uploadKeyRef.current = saved.uploadId;
  const flight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    if (!file) { setFilePreview(""); return undefined; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Staged Resource Core data has its own bounded lifetime. Ordinary unmount
  // retains its opaque receipt for recovery; explicit discard retires it.


  const existingCover = isEdit ? workImageSrc(seedWork?.image) : "";
  const previewSrc = filePreview || existingCover;
  const hasImage = Boolean(file || stagedMedia || draft.coverResourceId);

  const contentKey = JSON.stringify([draft, file ? [file.name, file.size, file.lastModified] : null]);

  const canSubmit = useMemo(() => {
    if (busy) return false;
    if (saved.attempt) return true;
    if (saved.missingFile && !file && !stagedMedia) return false;
    if (refusedKey !== null && refusedKey === contentKey) return false;
    if (!String(draft.title || "").trim()) return false;
    if (!isEdit && !hasImage) return false;
    return true;
  }, [busy, saved.attempt, saved.missingFile, file, stagedMedia, refusedKey, contentKey, draft.title, isEdit, hasImage]);

  const toggleResource = (id) => {
    const key = String(id);
    set({
      resourceIds: draft.resourceIds.includes(key)
        ? draft.resourceIds.filter((x) => x !== key)
        : [...draft.resourceIds, key],
    });
  };

  const onPickFile = (e) => {
    const picked = e.target.files && e.target.files[0];
    if (!picked || busy || saved.attempt) return;
    setFile(picked);
    setError("");
    // Replacing the picture invalidates a previously staged upload; the new one
    // gets its own key so the two attempts can never collide.
    if (stagedMedia?.resourceId) {
      void actions.discardMedia(stagedMedia.resourceId);
      setStagedMedia(null);
    }
    uploadKeyRef.current = newIdempotencyKey();
    setSaved(old => ({ ...old, uploadId: uploadKeyRef.current, missingFile: picked.name }));
  };

  const submit = async () => {
    if (flight.current) return;
    flight.current = true;
    const owned = recoveryOwner(nativeSessionBoundary.account());
    try {
      if (saved.attempt) {
        setBusy(true); setError('');
        const durable = recoveryStore.get(nativeSessionBoundary.account(), `draft:showcase:1:${verseId}:${seedWork?.id || 'new'}`)?.attempt;
        const attempt = durable?.request?.idempotencyKey === saved.attempt.request.idempotencyKey ? durable : saved.attempt;
        const checked = await reconcileShowcaseSave({ ...actions,
          mayReplay: async () => owned() && mounted.current && await recoveryStore.flush() && owned() && mounted.current,
        }, attempt);
        if (!owned()) return;
        if (!checked.confirmed) { setError(checked.notice); return; }
        if (!mounted.current) return;
        recovery.discard();
        onSaved?.(checked.result.work, showcaseSaveOutcome(checked.result, isEdit));
        return;
      }
      await send();
    } catch (err) {
      if (owned()) setError(showcaseFailureNotice(err));
    } finally { flight.current = false; if (owned()) setBusy(false); }
  };

  const send = async () => {
    const title = String(draft.title || "").trim().slice(0, LIMITS.title);
    if (!title) { setError("A title is required."); return; }
    if (saved.missingFile && !file && !stagedMedia) { setError(`Reselect ${saved.missingFile}. Your text was restored.`); return; }
    if (!isEdit && !hasImage) { setError("Add an image to publish a work."); return; }

    const owned = recoveryOwner(nativeSessionBoundary.account());
    setBusy(true);
    setError("");

    let media = stagedMedia;
    try {
      if (file && !media) {
        media = await actions.stageMedia(file, uploadKeyRef.current);
        if (!owned()) return;
        if (!media?.resourceId) throw new Error('The image upload could not be confirmed.');
        if (!mounted.current) {
          // The user may already have reopened and edited this draft. Keep the
          // receipt on that latest row without replacing newer text or a new
          // file choice. Leaving during staging never starts a work POST.
          const account = nativeSessionBoundary.account();
          const key = `draft:showcase:1:${verseId}:${seedWork?.id || 'new'}`;
          const current = recoveryStore.get(account, key);
          if (current?.uploadId === uploadKeyRef.current && !current.attempt) {
            recoveryStore.put(account, key, { ...current, stagedMedia: { resourceId: media.resourceId } }, 'draft');
            await recoveryStore.flush();
          }
          return;
        }
        setStagedMedia(media);
        if (!await recoveryStore.flush()) throw new Error('The image receipt could not be preserved on this device.');
      }
    } catch (err) {
      setBusy(false);
      // The draft is untouched: only the upload failed.
      setError(showcaseFailureNotice(err));
      return;
    }

    const orderRaw = String(draft.displayOrder || "").trim();
    const orderNum = orderRaw === "" ? null : Number(orderRaw);
    const showcase = {
      title,
      statement: String(draft.statement || "").trim().slice(0, LIMITS.statement),
      medium: String(draft.medium || "").trim().slice(0, LIMITS.medium),
      year: String(draft.year || "").trim().slice(0, LIMITS.year),
      series: String(draft.series || "").trim().slice(0, LIMITS.series),
      credits: String(draft.credits || "").trim().slice(0, LIMITS.credits),
      client: String(draft.client || "").trim().slice(0, LIMITS.client),
      location: String(draft.location || "").trim().slice(0, LIMITS.location),
      dimensions: String(draft.dimensions || "").trim().slice(0, LIMITS.dimensions),
      processNote: String(draft.processNote || "").trim().slice(0, LIMITS.processNote),
      resourceIds: draft.resourceIds.slice(0, 50),
      displayOrder: orderNum !== null && Number.isFinite(orderNum) ? orderNum : null,
      coverResourceId: media?.resourceId || draft.coverResourceId || null,
    };

    const request = { showcase, visibility: draft.visibility, idempotencyKey: attemptRef.current,
      ...(isEdit ? { workId: seedWork.id, expectedUpdatedAt: seedWork.updatedAt } : {}) };
    const attempt = { kind: isEdit ? 'edit' : 'create', request };
    setSaved(old => ({ ...old, attempt }));
    if (recoveryStore.get(nativeSessionBoundary.account(), `draft:showcase:1:${verseId}:${seedWork?.id || 'new'}`)?.attempt?.request?.idempotencyKey !== request.idempotencyKey || !await recoveryStore.flush() || !owned()) {
      setSaved(old => ({ ...old, attempt: null }));
      setError('This device could not preserve the save request. Nothing was sent. Keep this editor open.');
      return;
    }
    try {
      const result = await (isEdit ? actions.editWork(request) : actions.createWork(request));
      if (!owned()) return;
      if (!result?.work?.id) throw new Error('The save returned no work. Check its outcome before trying again.');
      setSaved(old => ({ ...old, attempt: { ...attempt, result } }));
      if (!await recoveryStore.flush()) { setError('The save succeeded, but its receipt could not be preserved on this device. Keep this editor open.'); return; }
      if (!mounted.current) return; // The durable receipt is available on re-entry.
      recovery.discard();
      onSaved?.(result.work, showcaseSaveOutcome(result, isEdit));
    } catch (err) {
      if (!owned()) return;
      if (showcaseDefiniteFailure(err)) {
        attemptRef.current = newIdempotencyKey();
        setSaved(old => ({ ...old, attempt: null, attemptId: attemptRef.current }));
        if (err?.response?.data?.code === 'content_refused') setRefusedKey(contentKey);
      }
      setError(showcaseFailureNotice(err));
    }
  };

  // Closing is navigation, not cancellation of a committed operation. Keep all
  // text and staged receipts. Explicit replacement is allowed only before send.
  const cancel = () => { if (!busy) onCancel?.(); };

  const attachable = resources.filter((r) => r && r.id);
  const errorId = error ? "sw-compose-error" : undefined;

  return (
    <div className="sw-compose" data-role="showcase-composer">
      {/* Strong page identity and one line of creator-facing guidance. Edit and
          New share this whole composition, so the two cannot drift. */}
      <div className="ct">{isEdit ? "Edit work" : "New work"}</div>
      <h1>{isEdit ? "Edit this work" : "Hang a new work"}</h1>
      <p className="guide">
        {isEdit
          ? "Change anything here — the image, the Story, or the details on the plaque. Save applies your changes."
          : "An image and a title are all you need to hang a work. Everything else can be added later."}
      </p>

      <fieldset className="sw-compose-fields" disabled={busy || Boolean(saved.attempt)}>
      <div className="sw-cgrid">
        {/* image */}
        <div>
          <label className={`sw-drop${previewSrc ? " filled" : ""}`} htmlFor="sw-compose-file">
            {previewSrc ? (
              <div className="sw-art"><img src={previewSrc} alt="Work preview" /></div>
            ) : (
              <>
                <span className="di"><ImagePlus size={22} strokeWidth={1.7} aria-hidden="true" /></span>
                <div style={{ fontSize: 13 }}>Add the work image</div>
                <div style={{ fontSize: 11, color: "var(--faint)" }}>PNG, JPG, WEBP or GIF</div>
              </>
            )}
          </label>
          <NativeFileInput id="sw-compose-file" type="file" accept="image/*" onChange={onPickFile}
            style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }} />
          {previewSrc ? (
            <div style={{ marginTop: 8, textAlign: "center" }}>
              <label className="sw-ghostbtn" htmlFor="sw-compose-file" style={{ cursor: "pointer" }}>
                <ImagePlus size={13} strokeWidth={1.8} aria-hidden="true" /> Replace image
              </label>
            </div>
          ) : null}
        </div>

        {/* primary fields */}
        <div>
          <div className="sw-cfield">
            <label className="cl" htmlFor="sw-compose-title">Title <span className="req">required</span></label>
            <input id="sw-compose-title" className="sw-cinput title" value={draft.title}
              maxLength={LIMITS.title} placeholder="The title of this work" required
              aria-describedby={errorId}
              onChange={(e) => set({ title: e.target.value })} />
          </div>

          {/* STORY. This is the canonical Work statement — the same durable
              `showcase.statement` this composer has always written. It already
              means "what this piece is, how it was made and what it means", so
              the polish round gives it the owner-facing name the wall now uses
              instead of introducing a second field with an overlapping meaning.
              The bound is the field's existing 1200-character limit; it is shown
              rather than silently enforced by maxLength alone. */}
          <div className="sw-cfield">
            <label className="cl" htmlFor="sw-compose-statement">
              Story <span className="opt">behind this work</span>
              <span className="ct" aria-hidden="true">{String(draft.statement || "").length}/{LIMITS.statement}</span>
            </label>
            <textarea id="sw-compose-statement" className="sw-cinput stmt" value={draft.statement}
              maxLength={LIMITS.statement}
              aria-describedby="sw-compose-statement-hint"
              placeholder="The meaning, history, process or context behind this piece."
              onChange={(e) => set({ statement: e.target.value })} />
            <div className="hint" id="sw-compose-statement-hint">
              Shown in full on the work’s own page, and as a short excerpt on the wall.
            </div>
          </div>

          <div className="sw-crow">
            <div className="sw-cfield">
              <label className="cl" htmlFor="sw-compose-medium">Medium</label>
              <input id="sw-compose-medium" className="sw-cinput" value={draft.medium} maxLength={LIMITS.medium}
                placeholder="e.g. Oil on linen" onChange={(e) => set({ medium: e.target.value })} />
            </div>
            <div className="sw-cfield">
              <label className="cl" htmlFor="sw-compose-year">Year</label>
              <input id="sw-compose-year" className="sw-cinput" value={draft.year} maxLength={LIMITS.year}
                placeholder="e.g. 2024" onChange={(e) => set({ year: e.target.value })} />
            </div>
          </div>

          <div className="sw-cfield">
            <div className="cl" id="sw-compose-vis-label">Visibility</div>
            <div className="sw-seg" role="radiogroup" aria-labelledby="sw-compose-vis-label">
              {VISIBILITY.map((v) => (
                <button key={v.value} type="button" role="radio" aria-checked={draft.visibility === v.value}
                  title={v.hint} className={draft.visibility === v.value ? "on" : ""}
                  onClick={() => set({ visibility: v.value })}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* secondary */}
      <div className="sw-cgroup">
      <div className="sw-lbl">On the plaque</div>
      <div className="sw-crow">
        <div className="sw-cfield">
          <label className="cl" htmlFor="sw-compose-series">Series <span className="opt">groups works that share the name</span></label>
          <input id="sw-compose-series" className="sw-cinput" value={draft.series} maxLength={LIMITS.series}
            placeholder="e.g. Tidewrack" onChange={(e) => set({ series: e.target.value })} />
        </div>
        <div className="sw-cfield">
          <label className="cl" htmlFor="sw-compose-credits">Credits <span className="opt">optional</span></label>
          <input id="sw-compose-credits" className="sw-cinput" value={draft.credits} maxLength={LIMITS.credits}
            placeholder="e.g. Studio assistance, collaborators" onChange={(e) => set({ credits: e.target.value })} />
        </div>
      </div>

      </div>

      {attachable.length > 0 ? (
        <div className="sw-cgroup">
        <div className="sw-lbl">Studio materials</div>
        <div className="sw-cfield">
          <div className="cl">Attach materials <span className="opt">from the shelf</span></div>
          {attachable.map((r) => {
            const id = String(r.id);
            return (
              <label key={id} className="sw-attach">
                <input type="checkbox" checked={draft.resourceIds.includes(id)} onChange={() => toggleResource(id)} />
                <span className="info"><span className="t">{String(r.title || r.label || "Material").trim()}</span></span>
                <span className="sw-railmat ty" style={{ border: "none", padding: 0, width: "auto" }}>{resourceType(r)}</span>
              </label>
            );
          })}
        </div>
        </div>
      ) : null}

      {/* Featuring is its own server operation with a zero-or-one guarantee, so
          it is done from the work itself rather than smuggled into a save. */}
      {isEdit && seedWork?.featured ? (
        <div className="sw-cfield">
          <span className="sw-ghostbtn on" aria-hidden="true">
            <Star size={14} strokeWidth={1.8} fill="currentColor" /> This is the featured work
          </span>
        </div>
      ) : null}

      {/* advanced (progressive disclosure) */}
      <div className="sw-disclose sw-cgroup">
        <button type="button" className="dh" aria-expanded={showAdvanced} onClick={() => setShowAdvanced((s) => !s)}>
          {showAdvanced ? <ChevronDown size={13} strokeWidth={2} /> : <ChevronRight size={13} strokeWidth={2} />}
          Advanced details
        </button>
        {showAdvanced ? (
          <>
            <div className="sw-crow">
              <div className="sw-cfield">
                <label className="cl" htmlFor="sw-compose-client">Client</label>
                <input id="sw-compose-client" className="sw-cinput" value={draft.client} maxLength={LIMITS.client}
                  placeholder="Commissioned by" onChange={(e) => set({ client: e.target.value })} />
              </div>
              <div className="sw-cfield">
                <label className="cl" htmlFor="sw-compose-location">Location</label>
                <input id="sw-compose-location" className="sw-cinput" value={draft.location} maxLength={LIMITS.location}
                  placeholder="Where it lives / was shown" onChange={(e) => set({ location: e.target.value })} />
              </div>
            </div>
            <div className="sw-crow">
              <div className="sw-cfield">
                <label className="cl" htmlFor="sw-compose-dimensions">Dimensions</label>
                <input id="sw-compose-dimensions" className="sw-cinput" value={draft.dimensions} maxLength={LIMITS.dimensions}
                  placeholder="e.g. 120 × 90 cm" onChange={(e) => set({ dimensions: e.target.value })} />
              </div>
              <div className="sw-cfield">
                <label className="cl" htmlFor="sw-compose-order">Display order <span className="opt">lower = first</span></label>
                <input id="sw-compose-order" className="sw-cinput" value={draft.displayOrder} inputMode="numeric"
                  placeholder="e.g. 1" onChange={(e) => set({ displayOrder: e.target.value })} />
              </div>
            </div>
            <div className="sw-cfield">
              <label className="cl" htmlFor="sw-compose-process">Process note <span className="opt">optional</span></label>
              <textarea id="sw-compose-process" className="sw-cinput stmt" value={draft.processNote} maxLength={LIMITS.processNote}
                placeholder="Notes on process, materials, or the making of this work."
                onChange={(e) => set({ processNote: e.target.value })} />
            </div>
          </>
        ) : null}
      </div>

      </fieldset>
      {saved.attempt && <p className="sw-cmsg" role="status">Your original request is kept while its outcome is checked. Closing keeps this draft.</p>}
      {(error || recovery.notice || (saved.missingFile && !file && !stagedMedia)) ? <div className="sw-cmsg" id="sw-compose-error" role="alert">{error || recovery.notice || `Reselect ${saved.missingFile}. Your text was restored.`}</div> : null}

      <div className="sw-cactions">
        <button type="button" className="sw-btn" aria-label="Close editor and keep draft" onClick={cancel} disabled={busy}>
          <X size={20} strokeWidth={1.8} />
        </button>
        <span className="sp" />
        <button type="button" className="sw-btn primary" aria-label={saved.attempt ? "Check saved work" : isEdit ? "Save changes" : "Publish work"} onClick={submit} disabled={!canSubmit}>
          {busy ? <Loader2 size={20} className="sw-spin" /> : saved.attempt ? <RotateCcw size={20} /> : <Check size={20} />}
        </button>
      </div>
    </div>
  );
}
