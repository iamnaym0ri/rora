import useComposerStages from "../../../platform/useComposerStages.js";
import ComposerRecoveryExit from '../../../platform/ComposerRecoveryExit.jsx';
import { useDurableFields } from '../../../platform/useDurableFields.js';
import { recoveryOwner } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
// DISCOVERY LOOP — the media COMPOSER. Creates / edits a loop media post through
// the EXISTING aesthetic post create/update endpoints behind the server-side
// manifest guard.
//
//   POST /verses/aesthetic/posts/create   multipart { meta, media[] }
//   POST /verses/aesthetic/posts/update   multipart { meta:{ …,postId }, media[] }
//
// Create contract (parking3 §Composer): send `meta.discoveryLoop`, send a
// `caption` (media-first — media OR caption required, NEVER title-only), resource
// ids only, force image_dominant/masonry/gallery (backend re-forces + re-derives
// mediaType and re-validates resources). Owner-only featured/pinned/sortIndex are
// only sent by a manager — the backend strips them from members regardless. An
// edit with no new image resends the existing media as `mediaMeta` so a
// metadata-only edit never blanks a cover.

import { useEffect, useMemo, useState } from "react";
import { EDIT_OUTCOME, createResponseOutcome, editErrorOutcome, editResponseOutcome } from "../../../main/contracts/editOutcome.js";
import { Ico, Seg, resolveMediaUrl } from "./discoveryLoopKit.jsx";

const CREATE_ENDPOINT = "/verses/aesthetic/posts/create";
const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";

const LIMITS = { title: 160, caption: 1200, label: 120, sourceLabel: 160, credit: 200, sourceUrl: 2000 };
const SOURCE_TYPES = [
  { key: "original", label: "Original", icon: "sparkle" },
  { key: "link", label: "Link", icon: "link" },
  { key: "remix", label: "Remix", icon: "shuffle" },
  { key: "reference", label: "Ref", icon: "quote" },
  { key: "resource", label: "Resource", icon: "folder" },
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
function seedVisibility(v) {
  const s = String(v || "public").toLowerCase();
  if (s === "members") return "followers";
  if (s === "owner_only") return "private";
  return s;
}
function toList(text) {
  return String(text || "").split(",").map((t) => t.trim()).filter(Boolean);
}

export default function DiscoveryLoopComposer({
  verseId, verseType, persona, author, mode = "create", seedSignal = null, resources = [], canFeature = false, onCancel, onSaved,
}) {
  const isEdit = mode === "edit" && seedSignal?.id;

  const [fields, setters, recovery] = useDurableFields(`discovery:1:${verseId}:${seedSignal?.id || 'new'}`, {
    title: seedSignal?.title || "",
    caption: seedSignal?.caption || "",
    promptLabel: seedSignal?.promptLabel || "",
    dropLabel: seedSignal?.dropLabel || "",
    interestText: Array.isArray(seedSignal?.interestTags) ? seedSignal.interestTags.join(", ") : "",
    tagsText: Array.isArray(seedSignal?.tags) ? seedSignal.tags.join(", ") : "",
    moodText: Array.isArray(seedSignal?.moodTags) ? seedSignal.moodTags.join(", ") : "",
    sourceType: seedSignal?.sourceType || "original",
    sourceLabel: seedSignal?.sourceLabel || "",
    sourceUrl: seedSignal?.sourceUrl || "",
    credit: seedSignal?.credit || "",
    visibility: seedVisibility(seedSignal?.visibility),
    featured: Boolean(seedSignal?.featured),
    pinned: Boolean(seedSignal?.pinned),
    resourceIds: Array.isArray(seedSignal?.resourceIds) ? seedSignal.resourceIds.map(String) : [],
    sortIndex: seedSignal?.sortIndex == null ? "" : String(seedSignal.sortIndex), missingFile: ''
  });
  const { title, caption, promptLabel, dropLabel, interestText, tagsText, moodText, sourceType, sourceLabel, sourceUrl, credit, visibility, featured, pinned, resourceIds, sortIndex, missingFile } = fields;
  const { setTitle, setCaption, setPromptLabel, setDropLabel, setInterestText, setTagsText, setMoodText, setSourceType, setSourceLabel, setSourceUrl, setCredit, setVisibility, setFeatured, setPinned, setResourceIds, setSortIndex, setMissingFile } = setters;
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [file, setFile] = useState(null);
  const postStages = useComposerStages({ scope: `discovery:1:${verseId}:new`, target: { kind: "verse_post", verseType, verseId }, files: file ? [file] : [], enabled: !isEdit,
    draftSnapshot: JSON.stringify(fields), onRecovered: recovery.discard });
  const [filePreview, setFilePreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The post a refusal was for: Save waits until it changes.
  const [refusedKey, setRefusedKey] = useState(null);

  useEffect(() => {
    if (!file) { setFilePreview(""); return undefined; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const existingCover = seedSignal?.coverUrl ? resolveMediaUrl(seedSignal.coverUrl) : "";
  const previewSrc = filePreview || existingCover;

  // Media-first: a post needs media OR a caption. Title alone is never enough.
  const hasMediaOnEdit = isEdit && Array.isArray(seedSignal?.mediaUrls) && seedSignal.mediaUrls.length > 0;
  const contentKey = JSON.stringify([fields, file ? [file.name, file.size, file.lastModified] : null]);
  const canSubmit = useMemo(
    () => !busy && (!!file || !!caption.trim() || hasMediaOnEdit) && !(refusedKey !== null && refusedKey === contentKey),
    [busy, file, caption, hasMediaOnEdit, refusedKey, contentKey],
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
    const cleanCaption = caption.trim().slice(0, LIMITS.caption);
    const cleanTitle = title.trim().slice(0, LIMITS.title);
    if (!file && !cleanCaption && !hasMediaOnEdit) {
      setError("Add media or a caption — a title alone can’t post to the loop.");
      return;
    }
    const cleanUrl = sourceUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) { setError("Source URL must start with http:// or https://"); return; }

    const owned = recoveryOwner(nativeSessionBoundary.account());
    setBusy(true);
    setError("");

    const discoveryLoop = {
      kind: "media_post",
      title: cleanTitle || null,
      caption: cleanCaption || null,
      promptLabel: promptLabel.trim().slice(0, LIMITS.label) || null,
      dropLabel: dropLabel.trim().slice(0, LIMITS.label) || null,
      tags: toList(tagsText).slice(0, 16),
      moodTags: toList(moodText).slice(0, 8),
      interestTags: toList(interestText).slice(0, 16),
      sourceType,
      sourceLabel: sourceLabel.trim().slice(0, LIMITS.sourceLabel) || null,
      sourceUrl: cleanUrl.slice(0, LIMITS.sourceUrl) || null,
      credit: credit.trim().slice(0, LIMITS.credit) || null,
      resourceIds: resourceIds.slice(0, 50),
    };
    // Owner-only fields — only send from a manager. The backend also strips
    // these for non-managers, so this is belt-and-suspenders.
    if (canFeature) {
      discoveryLoop.featured = Boolean(featured);
      discoveryLoop.pinned = Boolean(pinned);
      if (sortIndex.trim() !== "") {
        const n = Number(sortIndex.trim());
        if (Number.isFinite(n)) discoveryLoop.sortIndex = n;
      }
    }

    // caption = caption || title (media-first create contract). Backend re-forces
    // image_dominant/masonry/gallery + re-derives mediaType.
    const meta = {
      verseId,
      verseType,
      caption: cleanCaption || cleanTitle,
      visibility,
      hashtags: [],
      contentFamily: "image_dominant",
      layoutFamily: "masonry",
      focusMode: "gallery",
      discoveryLoop,
    };
    if (isEdit) {
      meta.postId = String(seedSignal.id);
      if (!file) meta.mediaMeta = preserveMediaMeta(seedSignal);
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
      const postId = res?.data?.postId || res?.data?.id || res?.data?.post?.id || (isEdit ? seedSignal.id : null);
      setBusy(false);
      // Published (or showing as before), or held for review; `mode` says
      // whether it was a new post or an edit.
      const accepted = isEdit ? editResponseOutcome(res?.data) : createResponseOutcome(res?.data);
      if (onSaved) onSaved({ postId, post: res?.data?.post || null, outcome: accepted.outcome, mode: isEdit ? "edit" : "create" });
    } catch (err) {
      if (presented || !owned()) return;
      setBusy(false);
      // A refused post wrote nothing: the fields keep the text to be changed,
      // and Save waits until something changes.
      const failure = editErrorOutcome(err);
      if (failure.outcome === EDIT_OUTCOME.REFUSED) { setRefusedKey(contentKey); setError(failure.notice); return; }
      if (err?.composerRecovery) { setError(err.message); return; }
      setError((!err?.response ? "The result is unknown. Check the Verse before trying again. " : "") + (err?.response?.data?.error || "Could not post to the loop. Please try again."));
    }
  };

  const attachable = resources.filter((r) => r && r.id);

  return (
    <div className="dl-compose" data-role="dl-composer">
      <div className="ct"><Ico name="radio" size={12} />{isEdit ? "Edit media post" : "New media post"}</div>
      <h2>{isEdit ? "Retune this signal." : "Add media to the loop."}</h2>

      <div className="dl-cgrid">
        <div>
          <label className={`dl-drop ${previewSrc ? "filled" : ""}`}>
            <NativeFileInput type="file" accept="image/*,video/*" onChange={onPickFile} style={{ display: "none" }} />
            {previewSrc ? (
              <div className="art" style={{ backgroundImage: `url(${previewSrc})` }} />
            ) : (
              <>
                <span className="di"><Ico name="image" size={22} /></span>
                <div style={{ fontSize: 13 }}>Add media</div>
                <div className="opt">Image or video · optional if you write a caption</div>
              </>
            )}
          </label>
          {previewSrc ? (
            <div style={{ marginTop: 8, textAlign: "center" }}>
              <label className="dl-btn sm ghost" style={{ cursor: "pointer" }}>
                <NativeFileInput type="file" accept="image/*,video/*" onChange={onPickFile} style={{ display: "none" }} />
                <Ico name="image" size={13} /> Replace media
              </label>
            </div>
          ) : null}
          <p className="dl-chelp">Media is optional — a caption alone still posts. A title alone does not.</p>
        </div>

        <div>
          <div className="dl-field">
            <div className="cl">Caption <span className="req">*</span> <span className="opt">or attach media</span></div>
            <textarea className="dl-input" value={caption} maxLength={LIMITS.caption} placeholder="What is this signal?" onChange={(e) => setCaption(e.target.value)} autoFocus />
          </div>

          <div className="dl-field">
            <div className="cl">Title <span className="opt">optional</span></div>
            <input className="dl-input title" value={title} maxLength={LIMITS.title} placeholder="Name this post…" onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="dl-crow">
            <div className="dl-field">
              <div className="cl">Prompt <span className="opt">optional</span></div>
              <input className="dl-input" value={promptLabel} maxLength={LIMITS.label} placeholder="e.g. Golden hour" onChange={(e) => setPromptLabel(e.target.value)} />
            </div>
            <div className="dl-field">
              <div className="cl">Drop <span className="opt">optional</span></div>
              <input className="dl-input" value={dropLabel} maxLength={LIMITS.label} placeholder="e.g. Week 3" onChange={(e) => setDropLabel(e.target.value)} />
            </div>
          </div>

          <div className="dl-field">
            <div className="cl">Interest tags <span className="opt">comma separated</span></div>
            <input className="dl-input" value={interestText} placeholder="film, analog, street" onChange={(e) => setInterestText(e.target.value)} />
          </div>

          <div className="dl-crow">
            <div className="dl-field">
              <div className="cl">Tags</div>
              <input className="dl-input" value={tagsText} placeholder="portrait, moody" onChange={(e) => setTagsText(e.target.value)} />
            </div>
            <div className="dl-field">
              <div className="cl">Mood <span className="opt">max 8</span></div>
              <input className="dl-input" value={moodText} placeholder="warm, quiet" onChange={(e) => setMoodText(e.target.value)} />
            </div>
          </div>

          <div className="dl-field">
            <div className="cl">Source</div>
            <Seg value={sourceType} onChange={setSourceType} sm options={SOURCE_TYPES} />
          </div>

          <div className="dl-field">
            <div className="cl">Visibility</div>
            <Seg value={visibility} onChange={setVisibility} sm options={VISIBILITY} />
          </div>

          {canFeature ? (
            <div className="dl-crow">
              <button type="button" className={`dl-toggle ${featured ? "on" : ""}`} onClick={() => setFeatured((f) => !f)}>
                <span className="dlswitch" /><span className="lab">Feature<span className="d">Lead the Discover lane</span></span>
              </button>
              <button type="button" className={`dl-toggle ${pinned ? "on" : ""}`} onClick={() => setPinned((p) => !p)}>
                <span className="dlswitch" /><span className="lab">Pin<span className="d">Hold to the top</span></span>
              </button>
            </div>
          ) : null}

          <div className="dl-disclose">
            <button type="button" className="dh" onClick={() => setShowAdvanced((sv) => !sv)}>
              <Ico name={showAdvanced ? "chevD" : "chevR"} size={12} />Advanced · source, credit, references{canFeature ? ", order" : ""}
            </button>
            {showAdvanced ? (
              <>
                <div className="dl-crow">
                  <div className="dl-field">
                    <div className="cl">Source label</div>
                    <input className="dl-input" value={sourceLabel} maxLength={LIMITS.sourceLabel} placeholder="Where is this from?" onChange={(e) => setSourceLabel(e.target.value)} />
                  </div>
                  <div className="dl-field">
                    <div className="cl">Credit</div>
                    <input className="dl-input" value={credit} maxLength={LIMITS.credit} placeholder="Attribution" onChange={(e) => setCredit(e.target.value)} />
                  </div>
                </div>
                {(sourceType === "link" || sourceType === "reference" || sourceType === "remix" || sourceUrl.trim()) ? (
                  <div className="dl-field">
                    <div className="cl">Source URL <span className="opt">http / https only</span></div>
                    <input className="dl-input" value={sourceUrl} maxLength={LIMITS.sourceUrl} placeholder="https://…" onChange={(e) => setSourceUrl(e.target.value)} />
                  </div>
                ) : null}
                {attachable.length ? (
                  <div className="dl-field">
                    <div className="cl">Attach references <span className="opt">from the library</span></div>
                    <div className="dl-attachpick">
                      {attachable.map((r) => {
                        const id = String(r.id);
                        const on = resourceIds.includes(id);
                        return (
                          <button type="button" key={id} className={`dl-ctag ${on ? "on" : ""}`} onClick={() => toggleResource(id)}>
                            <Ico name={on ? "check" : "paperclip"} size={12} />{String(r.title || r.label || resType(r)).slice(0, 30)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                {canFeature ? (
                  <div className="dl-field" style={{ maxWidth: 200 }}>
                    <div className="cl">Sort index <span className="opt">lower = first</span></div>
                    <input className="dl-input" value={sortIndex} inputMode="numeric" placeholder="auto" onChange={(e) => setSortIndex(e.target.value)} />
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          <ComposerRecoveryExit stages={postStages} disabled={busy} className="dl-btn" onRecovered={() => onSaved?.({ postId: null, post: null, outcome: EDIT_OUTCOME.VISIBLE, mode: 'create' })} />
          {postStages.recovery ? <div className="dl-cmsg">{postStages.recovery}<button type="button" className="dl-btn" disabled={busy} style={{ minHeight: 48, minWidth: 48 }} onClick={async () => {
            const res = await postStages.check();
            if (res) onSaved?.({ postId: res.data?.postId || null, post: res.data?.post || null, outcome: EDIT_OUTCOME.VISIBLE, mode: 'create' });
          }}>Check again</button></div> : null}
          {(error || recovery.notice || (missingFile && !file)) ? <div className="dl-cmsg">{error || recovery.notice || `Reselect ${missingFile}. Your text and settings were restored.`}</div> : null}

          <div style={{ display: "flex", gap: 9, marginTop: 8, flexWrap: "wrap" }}>
            <button type="button" className="dl-btn primary" onClick={submit} disabled={!canSubmit}>
              <Ico name={busy ? "clock" : "check"} size={15} />{isEdit ? "Save changes" : "Post to loop"}
            </button>
            <button type="button" className="dl-btn" onClick={() => { recovery.discard(); onCancel?.(); }} disabled={busy}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}
