import useComposerStages from "../../../platform/useComposerStages.js";
import ComposerRecoveryExit from '../../../platform/ComposerRecoveryExit.jsx';
import { useDurableFields } from '../../../platform/useDurableFields.js';
import { recoveryOwner } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
// COLLECTION ATLAS — the entry COMPOSER: a field-log form with progressive
// disclosure. Creates / edits an atlas entry through the EXISTING aesthetic post
// create/update endpoints behind the server-side manifest guard.
//
//   POST /verses/aesthetic/posts/create   multipart { meta, media[] }
//   POST /verses/aesthetic/posts/update   multipart { meta:{ …,postId }, media[] }
//
// Create contract (blueprint §3): send `meta.collectionAtlas`, send
// `caption = note || title` (an atlas entry is text-first — no media required),
// resource ids only, force text_image/masonry/contextual (backend re-forces).
// An edit with no new image resends the existing media as `mediaMeta` so a
// metadata-only edit never blanks a cover.

import { useEffect, useMemo, useState } from "react";
import { EDIT_OUTCOME, createResponseOutcome, editErrorOutcome, editResponseOutcome } from "../../../main/contracts/editOutcome.js";
import { Ico, Seg, resolveMediaUrl } from "./atlasKit.jsx";

const CREATE_ENDPOINT = "/verses/aesthetic/posts/create";
const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";

const LIMITS = { title: 200, note: 1200, sectionLabel: 120, sourceLabel: 160, credit: 160, sourceUrl: 2000 };
const SOURCE_TYPES = [
  { key: "note", label: "Note" }, { key: "link", label: "Link" }, { key: "image", label: "Image" },
  { key: "file", label: "File" }, { key: "reference", label: "Ref" }, { key: "saved", label: "Saved" },
];
const VISIBILITY = [
  { key: "public", label: "Public", icon: "globe" },
  { key: "followers", label: "Members", icon: "users" },
  { key: "private", label: "Private", icon: "lock" },
];

function resType(r) { return String(r?.resource_type || r?.resourceType || "file").toLowerCase(); }

function preserveMediaMeta(seed) {
  const raw = seed?.rawPost?.media;
  if (Array.isArray(raw) && raw.some((m) => m && m.url)) return raw.filter((m) => m && m.url);
  const urls = Array.isArray(seed?.mediaUrls) ? seed.mediaUrls : [];
  return urls.filter(Boolean).map((url, i) => ({ url, kind: "image", isCover: i === 0 }));
}

// map the entry's stored visibility back to a composer choice
function seedVisibility(v) {
  const s = String(v || "public").toLowerCase();
  if (s === "members") return "followers";
  if (s === "owner_only") return "private";
  return s;
}

export default function AtlasComposer({
  verseId, verseType, persona, author, mode = "create", seedEntry = null, resources = [], canFeature = false, onCancel, onSaved,
}) {
  const isEdit = mode === "edit" && seedEntry?.id;

  const [fields, setters, recovery] = useDurableFields(`atlas:1:${verseId}:${seedEntry?.id || 'new'}`, {
    title: seedEntry?.title || "",
    note: seedEntry?.note || "",
    sectionLabel: seedEntry?.sectionLabel && seedEntry.sectionKey !== "uncategorized" ? seedEntry.sectionLabel : "",
    tagsText: Array.isArray(seedEntry?.tags) ? seedEntry.tags.join(", ") : "",
    sourceType: seedEntry?.sourceType || "note",
    sourceLabel: seedEntry?.sourceLabel || "",
    sourceUrl: seedEntry?.sourceUrl || "",
    credit: seedEntry?.credit || "",
    visibility: seedVisibility(seedEntry?.visibility),
    featured: Boolean(seedEntry?.featured),
    pinned: Boolean(seedEntry?.pinned),
    resourceIds: Array.isArray(seedEntry?.resourceIds) ? seedEntry.resourceIds.map(String) : [],
    capturedAt: seedEntry?.capturedAt ? String(seedEntry.capturedAt).slice(0, 10) : "",
    sortIndex: seedEntry?.sortIndex == null ? "" : String(seedEntry.sortIndex), missingFile: ''
  });
  const { title, note, sectionLabel, tagsText, sourceType, sourceLabel, sourceUrl, credit, visibility, featured, pinned, resourceIds, capturedAt, sortIndex, missingFile } = fields;
  const { setTitle, setNote, setSectionLabel, setTagsText, setSourceType, setSourceLabel, setSourceUrl, setCredit, setVisibility, setFeatured, setPinned, setResourceIds, setCapturedAt, setSortIndex, setMissingFile } = setters;
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [file, setFile] = useState(null);
  const postStages = useComposerStages({ scope: `atlas:1:${verseId}:new`, target: { kind: "verse_post", verseType, verseId }, files: file ? [file] : [], enabled: !isEdit,
    draftSnapshot: JSON.stringify(fields), onRecovered: recovery.discard });
  const [filePreview, setFilePreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The entry a refusal was for: Save waits until it changes.
  const [refusedKey, setRefusedKey] = useState(null);

  useEffect(() => {
    if (!file) { setFilePreview(""); return undefined; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const existingCover = seedEntry?.coverUrl ? resolveMediaUrl(seedEntry.coverUrl) : "";
  const previewSrc = filePreview || existingCover;

  const contentKey = JSON.stringify([fields, file ? [file.name, file.size, file.lastModified] : null]);

  // An atlas entry only needs a title (text-first). Media is always optional.
  const canSubmit = useMemo(
    () => !busy && !!title.trim() && !(refusedKey !== null && refusedKey === contentKey),
    [busy, title, refusedKey, contentKey],
  );

  const toggleResource = (id) => {
    const key = String(id);
    setResourceIds((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const onPickFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) { setFile(f); setMissingFile(f.name); }
  };

  const submit = async () => {
    const cleanTitle = title.trim().slice(0, LIMITS.title);
    if (!cleanTitle) { setError("Give the entry a title to log it."); return; }
    const cleanUrl = sourceUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) { setError("Source URL must start with http:// or https://"); return; }

    const owned = recoveryOwner(nativeSessionBoundary.account());
    setBusy(true);
    setError("");

    const tags = tagsText.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 16);
    const cleanNote = note.trim().slice(0, LIMITS.note);
    const cleanSection = sectionLabel.trim().slice(0, LIMITS.sectionLabel);

    const collectionAtlas = {
      kind: "entry",
      title: cleanTitle,
      note: cleanNote,
      tags,
      sourceType,
      sourceLabel: sourceLabel.trim().slice(0, LIMITS.sourceLabel) || null,
      sourceUrl: cleanUrl.slice(0, LIMITS.sourceUrl) || null,
      credit: credit.trim().slice(0, LIMITS.credit) || null,
      featured: canFeature ? Boolean(featured) : Boolean(seedEntry?.featured),
      pinned: Boolean(pinned),
      resourceIds: resourceIds.slice(0, 50),
    };
    if (cleanSection) {
      collectionAtlas.sectionLabel = cleanSection;
      collectionAtlas.sectionKey = cleanSection.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "uncategorized";
    }
    if (capturedAt.trim()) collectionAtlas.capturedAt = new Date(capturedAt.trim()).toISOString();
    if (sortIndex.trim() !== "") {
      const n = Number(sortIndex.trim());
      if (Number.isFinite(n)) collectionAtlas.sortIndex = n;
    }

    // caption = note || title (blueprint create contract — no metadata-only create)
    const meta = {
      verseId,
      verseType,
      caption: (cleanNote || cleanTitle),
      visibility,
      hashtags: [],
      contentFamily: "text_image",
      layoutFamily: "masonry",
      focusMode: "contextual",
      collectionAtlas,
    };
    if (isEdit) {
      meta.postId = String(seedEntry.id);
      if (!file) meta.mediaMeta = preserveMediaMeta(seedEntry);
    }

    const fd = new FormData();
    fd.append("meta", JSON.stringify(meta));
    if (file) fd.append("media", file);

    let presented = false;
    try {
      const res = await postStages.post(isEdit ? UPDATE_ENDPOINT : CREATE_ENDPOINT, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      }, isEdit ? undefined : { persona, author,
        media: file ? [{ file, kind: file.type.startsWith('video/') ? 'video' : 'image' }] : [],
        onPosted: ({ postId: localId, post }) => {
          presented = true; setBusy(false);
          onSaved?.({ postId: localId, post, outcome: EDIT_OUTCOME.VISIBLE, mode: 'create', optimistic: true });
        },
      });
      if (presented || !owned()) return;
      if (!res?.data?.composerRecovered) recovery.discard();
      const postId = res?.data?.postId || res?.data?.id || res?.data?.post?.id || (isEdit ? seedEntry.id : null);
      setBusy(false);
      // Published (or showing as before), or held for review; `mode` says
      // whether it was a new entry or an edit.
      const accepted = isEdit ? editResponseOutcome(res?.data) : createResponseOutcome(res?.data);
      if (onSaved) onSaved({ postId, post: res?.data?.post || null, outcome: accepted.outcome, mode: isEdit ? "edit" : "create" });
    } catch (err) {
      if (presented || !owned()) return;
      setBusy(false);
      // A refused entry wrote nothing: the fields keep the text to be changed,
      // and Save waits until something changes.
      const failure = editErrorOutcome(err);
      if (failure.outcome === EDIT_OUTCOME.REFUSED) { setRefusedKey(contentKey); setError(failure.notice); return; }
      if (err?.composerRecovery) { setError(err.message); return; }
      setError((!err?.response ? "The result is unknown. Check the Verse before trying again. " : "") + (err?.response?.data?.error || "Could not save this entry. Please try again."));
    }
  };

  const attachable = resources.filter((r) => r && r.id);

  return (
    <div className="ca-compose" data-role="atlas-composer">
      <div className="ct"><Ico name="edit" size={12} />{isEdit ? "Edit atlas entry" : "New atlas entry"}</div>
      <h2>{isEdit ? "Revise this entry." : "Log a new entry."}</h2>

      <div className="ca-cgrid">
        <div>
          <label className={`ca-drop ${previewSrc ? "filled" : ""}`}>
            <NativeFileInput type="file" accept="image/*" onChange={onPickFile} style={{ display: "none" }} />
            {previewSrc ? (
              <div className="art" style={{ backgroundImage: `url(${previewSrc})` }} />
            ) : (
              <>
                <span className="di"><Ico name="image" size={22} /></span>
                <div style={{ fontSize: 13 }}>Add a cover image</div>
                <div className="opt">Optional — a note or title alone is a good plate</div>
              </>
            )}
          </label>
          {previewSrc ? (
            <div style={{ marginTop: 8, textAlign: "center" }}>
              <label className="ca-ghostbtn" style={{ cursor: "pointer" }}>
                <NativeFileInput type="file" accept="image/*" onChange={onPickFile} style={{ display: "none" }} />
                <Ico name="image" size={13} /> Replace image
              </label>
            </div>
          ) : null}
          <p className="ca-chelp">Image is optional. A note or title alone makes a perfectly good plate.</p>
        </div>

        <div>
          <div className="ca-cfield">
            <div className="cl">Title <span className="req">*</span></div>
            <input className="ca-cinput title" value={title} maxLength={LIMITS.title} placeholder="Name this entry…" onChange={(e) => setTitle(e.target.value)} autoFocus />
          </div>

          <div className="ca-cfield">
            <div className="cl">Note <span className="opt">becomes the caption</span></div>
            <textarea className="ca-cinput note" value={note} maxLength={LIMITS.note} placeholder="Why does this belong in the atlas?" onChange={(e) => setNote(e.target.value)} />
            <p className="ca-chelp">Caption is generated from your note, or the title if the note is empty.</p>
          </div>

          <div className="ca-crow">
            <div className="ca-cfield">
              <div className="cl">Section</div>
              <input className="ca-cinput" value={sectionLabel} maxLength={LIMITS.sectionLabel} placeholder="Region label…" onChange={(e) => setSectionLabel(e.target.value)} />
            </div>
            <div className="ca-cfield">
              <div className="cl">Tags</div>
              <input className="ca-cinput" value={tagsText} placeholder="rust, wall, warm" onChange={(e) => setTagsText(e.target.value)} />
            </div>
          </div>

          <div className="ca-cfield">
            <div className="cl">Source type</div>
            <Seg value={sourceType} onChange={setSourceType} sm options={SOURCE_TYPES} />
          </div>

          <div className="ca-crow">
            <div className="ca-cfield">
              <div className="cl">Source label</div>
              <input className="ca-cinput" value={sourceLabel} maxLength={LIMITS.sourceLabel} placeholder="Where is this from?" onChange={(e) => setSourceLabel(e.target.value)} />
            </div>
            <div className="ca-cfield">
              <div className="cl">Credit</div>
              <input className="ca-cinput" value={credit} maxLength={LIMITS.credit} placeholder="Attribution" onChange={(e) => setCredit(e.target.value)} />
            </div>
          </div>

          {(sourceType === "link" || sourceType === "reference" || sourceUrl.trim()) ? (
            <div className="ca-cfield">
              <div className="cl">Source URL <span className="opt">http / https only</span></div>
              <input className="ca-cinput" value={sourceUrl} maxLength={LIMITS.sourceUrl} placeholder="https://…" onChange={(e) => setSourceUrl(e.target.value)} />
            </div>
          ) : null}

          <div className="ca-cfield" style={{ marginBottom: 16 }}>
            <div className="cl">Visibility</div>
            <Seg value={visibility} onChange={setVisibility} sm options={VISIBILITY} />
          </div>

          <div className="ca-crow">
            {canFeature ? (
              <button type="button" className={`ca-toggle ${featured ? "on" : ""}`} onClick={() => setFeatured((f) => !f)}>
                <span className="caswitch" /><span className="lab">Feature<span className="d">Keystone of the atlas</span></span>
              </button>
            ) : null}
            <button type="button" className={`ca-toggle ${pinned ? "on" : ""}`} onClick={() => setPinned((p) => !p)}>
              <span className="caswitch" /><span className="lab">Pin<span className="d">Hold to top of region</span></span>
            </button>
          </div>

          <div className="ca-disclose">
            <button type="button" className="dh" onClick={() => setShowAdvanced((s) => !s)}>
              <Ico name={showAdvanced ? "chevD" : "chevR"} size={12} />Advanced · sources, captured date, order
            </button>
            {showAdvanced ? (
              <>
                {attachable.length ? (
                  <div className="ca-cfield">
                    <div className="cl">Attach sources <span className="opt">from {`the library`}</span></div>
                    <div className="ca-attachpick">
                      {attachable.map((r) => {
                        const id = String(r.id);
                        const on = resourceIds.includes(id);
                        return (
                          <button type="button" key={id} className={`ca-ghostbtn ${on ? "on" : ""}`} onClick={() => toggleResource(id)}>
                            <Ico name={on ? "check" : "paperclip"} size={12} />{String(r.title || r.label || resType(r)).slice(0, 32)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                <div className="ca-crow">
                  <div className="ca-cfield"><div className="cl">Captured at</div><input className="ca-cinput" type="date" value={capturedAt} onChange={(e) => setCapturedAt(e.target.value)} /></div>
                  <div className="ca-cfield"><div className="cl">Sort index <span className="opt">lower = first</span></div><input className="ca-cinput" value={sortIndex} inputMode="numeric" placeholder="auto" onChange={(e) => setSortIndex(e.target.value)} /></div>
                </div>
              </>
            ) : null}
          </div>

          <ComposerRecoveryExit stages={postStages} disabled={busy} className="ca-btn" onRecovered={() => onSaved?.({ postId: null, post: null, outcome: EDIT_OUTCOME.VISIBLE, mode: 'create' })} />
          {postStages.recovery ? <div className="ca-cmsg">{postStages.recovery}<button type="button" className="ca-btn" disabled={busy} style={{ minHeight: 48, minWidth: 48 }} onClick={async () => {
            const res = await postStages.check();
            if (res) onSaved?.({ postId: res.data?.postId || null, post: res.data?.post || null, outcome: EDIT_OUTCOME.VISIBLE, mode: 'create' });
          }}>Check again</button></div> : null}
          {(error || recovery.notice || (missingFile && !file)) ? <div className="ca-cmsg">{error || recovery.notice || `Reselect ${missingFile}. Your text and settings were restored.`}</div> : null}

          <div style={{ display: "flex", gap: 9, marginTop: 8, flexWrap: "wrap" }}>
            <button type="button" className="ca-btn primary" onClick={submit} disabled={!canSubmit}>
              <Ico name={busy ? "clock" : "check"} size={15} />{isEdit ? "Save changes" : "Add to atlas"}
            </button>
            <button type="button" className="ca-btn" onClick={() => { recovery.discard(); onCancel?.(); }} disabled={busy}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}
