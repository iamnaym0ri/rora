// SHOWCASE — Work Composer (gallery_showcase.showcase_wall, Phase 3).
//
// Creates / edits a Showcase "work" through the EXISTING aesthetic post
// create/update endpoints. A work is image-first: the image is the post media,
// and the work's title/statement/medium/year/series/credits/etc. ride under
// `meta.showcase` (the Phase 1 contract). The composer forces the gallery Feed
// V2 semantics (image_dominant / masonry / gallery); the backend re-validates
// and re-forces them behind the server-side manifest guard, so this is a thin,
// honest client over the proven contract.
//
//   POST /verses/aesthetic/posts/create   multipart { meta, media[] }
//   POST /verses/aesthetic/posts/update   multipart { meta:{ ...,postId }, media[] }
//
// MEDIA PRESERVATION: the update endpoint rebuilds media from
// (meta.mediaMeta + uploaded files); an edit that uploads no new image resends
// the existing media as `mediaMeta` so a metadata-only edit (e.g. changing the
// title) never wipes the work's image. Progressive disclosure keeps the form
// from feeling like a tax form: Primary → Secondary → Advanced.

import { useMemo, useState, useEffect } from "react";
import { X, Check, Loader2, Star, ImagePlus, ChevronDown, ChevronRight } from "lucide-react";
import axios from "../../../axios.jsx";
import { resolveMediaUrl } from "./showcaseMedia.js";

const CREATE_ENDPOINT = "/verses/aesthetic/posts/create";
const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";

const VISIBILITY = [
  { value: "public", label: "Public" },
  { value: "followers", label: "Members" },
  { value: "private", label: "Private" },
];

const LIMITS = {
  title: 200, statement: 1200, medium: 120, year: 20, series: 120, credits: 500,
  client: 120, location: 120, dimensions: 120, processNote: 1200,
};

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

// Reconstruct the mediaMeta array that preserves the existing image on an edit
// with no newly-uploaded file. Prefer the raw media objects (carry storagePath);
// fall back to the plain URLs the feed exposed.
function preserveMediaMeta(seedWork) {
  const rawMedia = seedWork?.rawPost?.media;
  if (Array.isArray(rawMedia) && rawMedia.some((m) => m && m.url)) {
    return rawMedia.filter((m) => m && m.url);
  }
  const urls = Array.isArray(seedWork?.mediaUrls) ? seedWork.mediaUrls : [];
  return urls.filter(Boolean).map((url, i) => ({ url, kind: "image", isCover: i === 0 }));
}

export default function ShowcaseComposer({
  verseId,
  verseType,
  mode = "create",
  seedWork = null,
  resources = [],
  canFeature = false,
  onCancel,
  onSaved,
}) {
  const isEdit = mode === "edit" && seedWork?.id;

  const [title, setTitle] = useState(seedWork?.title || "");
  const [statement, setStatement] = useState(seedWork?.statement || "");
  const [medium, setMedium] = useState(seedWork?.medium || "");
  const [year, setYear] = useState(seedWork?.year || "");
  const [visibility, setVisibility] = useState(seedWork?.visibility || "public");
  const [series, setSeries] = useState(seedWork?.series || "");
  const [credits, setCredits] = useState(seedWork?.credits || "");
  const [featured, setFeatured] = useState(Boolean(seedWork?.featured));
  const [resourceIds, setResourceIds] = useState(
    Array.isArray(seedWork?.resourceIds) ? seedWork.resourceIds.map(String) : []
  );
  // advanced
  const [client, setClient] = useState(seedWork?.client || "");
  const [location, setLocation] = useState(seedWork?.location || "");
  const [dimensions, setDimensions] = useState(seedWork?.dimensions || "");
  const [processNote, setProcessNote] = useState(seedWork?.processNote || "");
  const [displayOrder, setDisplayOrder] = useState(
    seedWork?.displayOrder == null ? "" : String(seedWork.displayOrder)
  );
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // object-URL lifecycle for the chosen image preview
  useEffect(() => {
    if (!file) { setFilePreview(""); return undefined; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const existingCover = seedWork?.coverUrl ? resolveMediaUrl(seedWork.coverUrl) : "";
  const previewSrc = filePreview || existingCover;

  // A new work must have an image (image-first). An edit can keep its existing
  // image, so only the title is hard-required there.
  const canSubmit = useMemo(() => {
    if (busy) return false;
    if (!title.trim()) return false;
    if (!isEdit && !file) return false;
    return true;
  }, [busy, title, isEdit, file]);

  const toggleResource = (id) => {
    const key = String(id);
    setResourceIds((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const onPickFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) setFile(f);
  };

  const submit = async () => {
    const cleanTitle = title.trim().slice(0, LIMITS.title);
    if (!cleanTitle) { setError("A title is required."); return; }
    if (!isEdit && !file) { setError("Add an image to publish a work."); return; }

    setBusy(true);
    setError("");

    const orderNum = displayOrder.trim() === "" ? null : Number(displayOrder.trim());

    const showcase = {
      kind: "work",
      title: cleanTitle,
      statement: statement.trim().slice(0, LIMITS.statement),
      medium: medium.trim().slice(0, LIMITS.medium),
      year: year.trim().slice(0, LIMITS.year),
      series: series.trim().slice(0, LIMITS.series),
      credits: credits.trim().slice(0, LIMITS.credits),
      featured: canFeature ? Boolean(featured) : Boolean(seedWork?.featured),
      client: client.trim().slice(0, LIMITS.client),
      location: location.trim().slice(0, LIMITS.location),
      dimensions: dimensions.trim().slice(0, LIMITS.dimensions),
      processNote: processNote.trim().slice(0, LIMITS.processNote),
      resourceIds: resourceIds.slice(0, 50),
    };
    if (orderNum !== null && Number.isFinite(orderNum)) showcase.displayOrder = orderNum;

    const meta = {
      verseId,
      verseType,
      caption: "",
      visibility,
      hashtags: [],
      // Force the image-first gallery semantics (the backend re-forces these).
      contentFamily: "image_dominant",
      layoutFamily: "masonry",
      focusMode: "gallery",
      showcase,
    };
    if (isEdit) {
      meta.postId = String(seedWork.id);
      // No new image uploaded → preserve the existing media so a metadata-only
      // edit never blanks the work.
      if (!file) meta.mediaMeta = preserveMediaMeta(seedWork);
    }

    const fd = new FormData();
    fd.append("meta", JSON.stringify(meta));
    if (file) fd.append("media", file);

    try {
      const res = await axios.post(isEdit ? UPDATE_ENDPOINT : CREATE_ENDPOINT, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const postId =
        res?.data?.postId || res?.data?.id || res?.data?.post?.id || (isEdit ? seedWork.id : null);
      setBusy(false);
      if (onSaved) onSaved({ postId, post: res?.data?.post || null });
    } catch (err) {
      setBusy(false);
      setError(err?.response?.data?.error || "Could not save this work. Please try again.");
    }
  };

  const attachable = resources.filter((r) => r && r.id);

  return (
    <div className="sw-compose" data-role="showcase-composer">
      <div className="ct">{isEdit ? "Edit work" : "New work"}</div>

      <div className="sw-cgrid">
        {/* image */}
        <div>
          <label className={`sw-drop${previewSrc ? " filled" : ""}`}>
            <input type="file" accept="image/*" onChange={onPickFile} style={{ display: "none" }} />
            {previewSrc ? (
              <div className="sw-art"><img src={previewSrc} alt="Work preview" /></div>
            ) : (
              <>
                <span className="di"><ImagePlus size={22} strokeWidth={1.7} /></span>
                <div style={{ fontSize: 13 }}>Add the work image</div>
                <div style={{ fontSize: 11, color: "var(--faint)" }}>PNG, JPG, or WEBP</div>
              </>
            )}
          </label>
          {previewSrc ? (
            <div style={{ marginTop: 8, textAlign: "center" }}>
              <label className="sw-ghostbtn" style={{ cursor: "pointer" }}>
                <input type="file" accept="image/*" onChange={onPickFile} style={{ display: "none" }} />
                <ImagePlus size={13} strokeWidth={1.8} /> Replace image
              </label>
            </div>
          ) : null}
        </div>

        {/* primary fields */}
        <div>
          <div className="sw-cfield">
            <div className="cl">Title</div>
            <input
              className="sw-cinput title"
              value={title}
              maxLength={LIMITS.title}
              placeholder="The title of this work"
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="sw-cfield">
            <div className="cl">Statement <span className="opt">about the work</span></div>
            <textarea
              className="sw-cinput stmt"
              value={statement}
              maxLength={LIMITS.statement}
              placeholder="A short statement about this piece — what it is, how it was made, what it means."
              onChange={(e) => setStatement(e.target.value)}
            />
          </div>

          <div className="sw-crow">
            <div className="sw-cfield">
              <div className="cl">Medium</div>
              <input className="sw-cinput" value={medium} maxLength={LIMITS.medium}
                placeholder="e.g. Oil on linen" onChange={(e) => setMedium(e.target.value)} />
            </div>
            <div className="sw-cfield">
              <div className="cl">Year</div>
              <input className="sw-cinput" value={year} maxLength={LIMITS.year}
                placeholder="e.g. 2024" onChange={(e) => setYear(e.target.value)} />
            </div>
          </div>

          <div className="sw-cfield">
            <div className="cl">Visibility</div>
            <div className="sw-seg" role="group" aria-label="Visibility">
              {VISIBILITY.map((v) => (
                <button key={v.value} type="button" className={visibility === v.value ? "on" : ""}
                  onClick={() => setVisibility(v.value)}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* secondary */}
      <div className="sw-crow">
        <div className="sw-cfield">
          <div className="cl">Series <span className="opt">groups works into a set</span></div>
          <input className="sw-cinput" value={series} maxLength={LIMITS.series}
            placeholder="e.g. Tidewrack" onChange={(e) => setSeries(e.target.value)} />
        </div>
        <div className="sw-cfield">
          <div className="cl">Credits <span className="opt">optional</span></div>
          <input className="sw-cinput" value={credits} maxLength={LIMITS.credits}
            placeholder="e.g. Studio assistance, collaborators" onChange={(e) => setCredits(e.target.value)} />
        </div>
      </div>

      {attachable.length > 0 ? (
        <div className="sw-cfield">
          <div className="cl">Attach materials <span className="opt">from the shelf</span></div>
          {attachable.map((r) => {
            const id = String(r.id);
            const checked = resourceIds.includes(id);
            return (
              <label key={id} className="sw-attach">
                <input type="checkbox" checked={checked} onChange={() => toggleResource(id)} />
                <span className="info"><span className="t">{String(r.title || r.label || "Material").trim()}</span></span>
                <span className="sw-railmat ty" style={{ border: "none", padding: 0, width: "auto" }}>{resourceType(r)}</span>
              </label>
            );
          })}
        </div>
      ) : null}

      {canFeature ? (
        <div className="sw-cfield">
          <button type="button" className={`sw-ghostbtn${featured ? " on" : ""}`} onClick={() => setFeatured((f) => !f)}>
            <Star size={14} strokeWidth={1.8} fill={featured ? "currentColor" : "none"} />
            {featured ? "Featured work" : "Feature this work"}
          </button>
        </div>
      ) : null}

      {/* advanced (progressive disclosure) */}
      <div className="sw-disclose">
        <button type="button" className="dh" onClick={() => setShowAdvanced((s) => !s)}>
          {showAdvanced ? <ChevronDown size={13} strokeWidth={2} /> : <ChevronRight size={13} strokeWidth={2} />}
          Advanced details
        </button>
        {showAdvanced ? (
          <>
            <div className="sw-crow">
              <div className="sw-cfield">
                <div className="cl">Client</div>
                <input className="sw-cinput" value={client} maxLength={LIMITS.client}
                  placeholder="Commissioned by" onChange={(e) => setClient(e.target.value)} />
              </div>
              <div className="sw-cfield">
                <div className="cl">Location</div>
                <input className="sw-cinput" value={location} maxLength={LIMITS.location}
                  placeholder="Where it lives / was shown" onChange={(e) => setLocation(e.target.value)} />
              </div>
            </div>
            <div className="sw-crow">
              <div className="sw-cfield">
                <div className="cl">Dimensions</div>
                <input className="sw-cinput" value={dimensions} maxLength={LIMITS.dimensions}
                  placeholder="e.g. 120 × 90 cm" onChange={(e) => setDimensions(e.target.value)} />
              </div>
              <div className="sw-cfield">
                <div className="cl">Display order <span className="opt">lower = first</span></div>
                <input className="sw-cinput" value={displayOrder} inputMode="numeric"
                  placeholder="e.g. 1" onChange={(e) => setDisplayOrder(e.target.value)} />
              </div>
            </div>
            <div className="sw-cfield">
              <div className="cl">Process note <span className="opt">optional</span></div>
              <textarea className="sw-cinput stmt" value={processNote} maxLength={LIMITS.processNote}
                placeholder="Notes on process, materials, or the making of this work."
                onChange={(e) => setProcessNote(e.target.value)} />
            </div>
          </>
        ) : null}
      </div>

      {error ? <div className="sw-cmsg">{error}</div> : null}

      <div className="sw-cactions">
        <button type="button" className="sw-btn" onClick={() => onCancel && onCancel()} disabled={busy}>
          <X size={15} strokeWidth={1.8} /> Cancel
        </button>
        <span className="sp" />
        <button type="button" className="sw-btn primary" onClick={submit} disabled={!canSubmit}>
          {busy ? <Loader2 size={15} className="sw-spin" strokeWidth={2} /> : <Check size={15} strokeWidth={2} />}
          {isEdit ? "Save changes" : "Publish work"}
        </button>
      </div>
    </div>
  );
}
