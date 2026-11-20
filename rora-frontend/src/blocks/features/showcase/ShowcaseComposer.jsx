import { useDurableDraft } from '../../../platform/useDurableDraft.js';
import { versePostingJobs } from '../../../platform/versePostingJobs.js';
import { notifyVerseWorkPosted } from '../../../platform/verseRefresh.js';
import { prepareShowcasePosting, submitShowcasePosting } from './showcasePosting.js';
import { describeAttachment, sameAttachmentSource } from '../../../main/messages/lib/mainAttachmentActions.js';
import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';
import { recoveryOwner, recoveryStore } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { confirmRora } from '../../../platform/confirmRora.js';
import { discardShowcaseDraft, reconcileShowcaseDraftImage, showcaseDraftStorageType, showcaseImageUnresolved, stageShowcaseDraftImage } from './showcaseDraftRecovery.js';
import ShowcaseDialog from './presentation/ShowcaseDialog.jsx';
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
    draft: initialDraft, attemptId: newIdempotencyKey(), uploadId: newIdempotencyKey(), uploadState: 'selected', stagedMedia: null, missingFile: '', attempt: null,
  }, { storageType: showcaseDraftStorageType });
  const draft = saved.draft;
  const setDraft = next => setSaved(old => ({ ...old, draft: typeof next === 'function' ? next(old.draft) : next }));
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // The draft a refusal was for: Save waits until it changes.
  const [refusedKey, setRefusedKey] = useState(null);
  const stagedMedia = saved.stagedMedia;
  const imageUnresolved = showcaseImageUnresolved(saved);
  const imageLocked = imageUnresolved || Boolean(saved.discardAttempt);
  const draftKey = `draft:showcase:1:${verseId}:${seedWork?.id || 'new'}`;

  // Upgrade legacy uncertain image rows to non-expiring mutation records.
  useEffect(() => {
    if (recovery.hasSaved && showcaseDraftStorageType(saved) === 'mutation') setSaved(old => old);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once for this editor's restored row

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
    if (saved.posting) return true; // Status-first recovery may not need local bytes.
    if (saved.attempt) return true;
    if (imageLocked || saved.fileRefusal) return false;
    if (saved.missingFile && !file && !stagedMedia) return false;
    if (refusedKey !== null && refusedKey === contentKey) return false;
    if (!String(draft.title || "").trim()) return false;
    if (!isEdit && !hasImage) return false;
    return true;
  }, [busy, saved.posting, saved.attempt, saved.missingFile, saved.fileRefusal, imageLocked, file, stagedMedia, refusedKey, contentKey, draft.title, isEdit, hasImage]);

  const toggleResource = (id) => {
    const key = String(id);
    set({
      resourceIds: draft.resourceIds.includes(key)
        ? draft.resourceIds.filter((x) => x !== key)
        : [...draft.resourceIds, key],
    });
  };

  const onPickFile = async (e) => {
    const picked = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!picked || busy || flight.current || saved.attempt || (!saved.posting && imageLocked)) return;
    const owned = recoveryOwner(nativeSessionBoundary.account());
    if (saved.posting) {
      const source = await describeAttachment(picked);
      if (!owned() || !mounted.current) return;
      if (sameAttachmentSource(source, saved.posting.fileSource)) setFile(picked);
      else setError('Choose the same image to check this post. Your original draft is kept.');
      return;
    }
    const nextUploadId = newIdempotencyKey();
    flight.current = true; setBusy(true); setError('');
    try {
      if (stagedMedia?.resourceId) {
        await discardShowcaseDraft({ store: recoveryStore, account: nativeSessionBoundary.account(), key: draftKey,
          live: owned, maySend: () => owned() && mounted.current, discardMedia: actions.discardMedia,
          intent: 'replace', replacementUploadId: nextUploadId });
      }
      if (!owned() || !mounted.current) return;
      uploadKeyRef.current = nextUploadId;
      setFile(picked);
      setSaved(old => ({ ...old, stagedMedia: null, uploadAttempt: null, discardAttempt: null,
        uploadId: nextUploadId, uploadState: 'selected', fileRefusal: '', missingFile: picked.name }));
    } catch (err) {
      if (owned() && mounted.current) { syncSavedImage(); setError(err.message); }
    } finally { flight.current = false; if (owned() && mounted.current) setBusy(false); }
  };

  const syncSavedImage = () => {
    const latest = recoveryStore.get(nativeSessionBoundary.account(), draftKey);
    if (latest?.uploadId === uploadKeyRef.current) setSaved(latest);
    else if (latest && saved.discardAttempt?.intent === 'replace'
      && saved.discardAttempt.replacementUploadId === latest.uploadId) {
      uploadKeyRef.current = latest.uploadId; setFile(null); setSaved(latest);
    }
    return latest;
  };

  const checkImage = async () => {
    if (flight.current || saved.attempt) return;
    const owned = recoveryOwner(nativeSessionBoundary.account());
    flight.current = true; setBusy(true); setError('');
    try {
      const latest = syncSavedImage();
      // A response received after unmount is already durable locally.
      if (latest?.stagedMedia && !showcaseImageUnresolved(latest) && !latest.discardAttempt) {
        setError('Image upload recovered. Review the draft before publishing.'); return;
      }
      const result = await reconcileShowcaseDraftImage({ store: recoveryStore, account: nativeSessionBoundary.account(), key: draftKey,
        readUpload: actions.readUpload, live: owned, mayRead: () => owned() && mounted.current });
      if (!owned() || !mounted.current) return;
      const checked = syncSavedImage();
      if (['selected', 'retired'].includes(checked?.uploadState) && !checked.missingFile) setFile(null);
      setError(result.notice);
    } catch (err) {
      if (owned() && mounted.current) setError(err?.message || 'Image status is unavailable. Your draft is kept.');
    } finally { flight.current = false; if (owned() && mounted.current) setBusy(false); }
  };

  const discard = async () => {
    if (flight.current || saved.posting || saved.attempt || imageUnresolved) return;
    const owned = recoveryOwner(nativeSessionBoundary.account());
    flight.current = true; setBusy(true); setError(''); setConfirmDiscard(false);
    try {
      const result = await discardShowcaseDraft({ store: recoveryStore, account: nativeSessionBoundary.account(), key: draftKey,
        live: owned, maySend: () => owned() && mounted.current, discardMedia: actions.discardMedia });
      if (!owned() || !mounted.current) return;
      if (result.replaced) {
        const latest = recoveryStore.get(nativeSessionBoundary.account(), draftKey);
        uploadKeyRef.current = latest.uploadId; setSaved(latest); setFile(null);
        setError('Image removed. Choose a replacement image.'); return;
      }
      recovery.discard();
      confirmRora('Draft discarded');
      onCancel?.();
    } catch (err) {
      if (owned() && mounted.current) { syncSavedImage(); setError(err.message); }
    } finally { flight.current = false; if (owned() && mounted.current) setBusy(false); }
  };

  const submit = async () => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true); setError('');
    const owned = recoveryOwner(nativeSessionBoundary.account());
    try {
      if (!isEdit) {
        const account = nativeSessionBoundary.account();
        if (!recoveryStore.get(account, draftKey) && !await recovery.persist(saved)) throw Error('Keep this editor open. The draft could not be saved.');
        const posting = await prepareShowcasePosting({ store: recoveryStore, account, key: draftKey, live: owned, file });
        if (!owned() || !mounted.current) return;
        const pending = versePostingJobs.start({ key: `${account}:${draftKey}:${posting.id}`, account, file,
          thumbnail: previewSrc, submit: progress => submitShowcasePosting({ store: recoveryStore, account, key: draftKey,
            live: owned, posting, file, actions, progress }).then(result => {
            // Release 2.2.19k (owner, H2): once confirmed (here or from the island's Try again) the wall it was posted
            // to refreshes itself, and keeps re-reading the work while it is still being checked (useVerseWorkWatch.js).
            if (result?.work?.id) notifyVerseWorkPosted(verseId, result.work.id);
            return result;
          }) });
        onCancel?.();
        await pending;
        return;
      }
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
      if (owned() && mounted.current) setError(showcaseFailureNotice(err));
    } finally { flight.current = false; if (owned() && mounted.current) setBusy(false); }
  };

  const send = async () => {
    if (saved.fileRefusal) { setError(unusableFileMessage(saved.fileRefusal)); return; }
    if (imageLocked) { checkImage(); return; }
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
        media = await stageShowcaseDraftImage({ store: recoveryStore, account: nativeSessionBoundary.account(), key: draftKey,
          file, uploadId: uploadKeyRef.current, stageMedia: actions.stageMedia, live: owned,
          maySend: () => owned() && mounted.current });
        if (!owned()) return;
        if (!mounted.current) return; // The helper retained the late receipt.
        syncSavedImage();
      }
    } catch (err) {
      if (owned() && mounted.current) {
        const latest = syncSavedImage();
        if (unusableFileError(err) || latest?.fileRefusal) setFile(null);
        setBusy(false); setError(unusableFileError(err) ? showcaseFailureNotice(err) : err.message || showcaseFailureNotice(err));
      }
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
  const fileRefusalMessage = saved.fileRefusal ? unusableFileMessage(saved.fileRefusal) : '';
  const errorId = error || fileRefusalMessage ? "sw-compose-error" : undefined;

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

      {saved.attempt?.refused ? <button type="button" className="sw-ghostbtn" onClick={() => {
        versePostingJobs.dismiss(`${nativeSessionBoundary.account()}:${draftKey}:${saved.posting?.id}`);
        const id = newIdempotencyKey(); attemptRef.current = id;
        setSaved(old => ({ ...old, posting: null, attempt: null, attemptId: id }));
      }}>Edit draft</button> : null}
      {saved.posting?.fileSource && !saved.attempt && !stagedMedia && !saved.fileRefusal ? <label className="sw-ghostbtn">
        Choose the same image to check this post
        <NativeFileInput type="file" accept="image/*" onChange={onPickFile} disabled={busy} />
      </label> : null}
      <fieldset className="sw-compose-fields" disabled={busy || Boolean(saved.posting) || Boolean(saved.attempt) || Boolean(saved.discardAttempt)}>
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
          <NativeFileInput id="sw-compose-file" type="file" accept="image/*" onChange={onPickFile} disabled={imageLocked}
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
      {imageLocked && <p className="sw-cmsg" role="status">Your image request is kept until its outcome is confirmed. Closing keeps this draft.</p>}
      {(error || fileRefusalMessage || recovery.notice || (!imageLocked && saved.missingFile && !file && !stagedMedia)) ? <div className="sw-cmsg" id="sw-compose-error" role="alert">{error || fileRefusalMessage || recovery.notice || `Reselect ${saved.missingFile}. Your text was restored.`}</div> : null}
      {saved.fileRefusal ? <button type="button" className="sw-btn" disabled={busy || imageLocked || Boolean(saved.attempt)} onClick={() => {
        versePostingJobs.dismiss(`${nativeSessionBoundary.account()}:${draftKey}:${saved.posting?.id}`);
        setFile(null); setError(''); setSaved(old => ({ ...old, posting: null, fileRefusal: '', uploadState: 'retired', missingFile: '' }));
      }}>Remove refused image</button> : null}

      <div className="sw-cactions">
        <button type="button" className="sw-btn" aria-label="Close editor and keep draft" onClick={cancel} disabled={busy}>
          <X size={20} strokeWidth={1.8} />
        </button>
        <button type="button" className="sw-btn danger" onClick={() => setConfirmDiscard(true)}
          disabled={busy || Boolean(saved.posting) || Boolean(saved.attempt) || imageUnresolved || saved.discardAttempt?.state === 'pending'}>Discard draft</button>
        <span className="sp" />
        {imageLocked ? <button type="button" className="sw-btn" onClick={checkImage} disabled={busy || Boolean(saved.attempt)}>Check image</button> : null}
        <button type="button" className="sw-btn primary" aria-label={saved.attempt ? "Check saved work" : isEdit ? "Save changes" : "Publish work"} onClick={submit} disabled={!canSubmit}>
          {busy ? <Loader2 size={20} className="sw-spin" /> : saved.attempt ? <RotateCcw size={20} /> : <Check size={20} />}
        </button>
      </div>
      {confirmDiscard ? <ShowcaseDialog title="Discard draft?" onClose={() => setConfirmDiscard(false)} className="sw-delete-dialog">
        <div className="sw-delete-confirm">
          <p>This removes this draft from this device{stagedMedia?.resourceId ? ' and discards its unpublished image' : ''}. Published work stays unchanged.</p>
          <div className="sw-delete-actions">
            <button type="button" className="sw-btn" data-autofocus onClick={() => setConfirmDiscard(false)}>Keep draft</button>
            <button type="button" className="sw-btn danger" onClick={discard}>Discard draft permanently</button>
          </div>
        </div>
      </ShowcaseDialog> : null}
    </div>
  );
}
