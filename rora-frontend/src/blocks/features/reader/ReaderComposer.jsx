// READER — Work Composer (editorial_journal.reader, Phase 3).
//
// Creates / edits a Reader "work" through the EXISTING post create/update
// endpoints (Mode B — title/excerpt/body-lite live in the post; the full
// paper/PDF lives in Resource Core via metadata.reader.resourceIds). It sends
// the Phase 1 metadata shape under `meta.reader` and forces the text-first
// Feed V2 semantics (text_only / column / reader). No new tables, no new
// scopes, no longform Mode A.
//
//   POST /verses/aesthetic/posts/create   multipart { meta }
//   POST /verses/aesthetic/posts/update   multipart { meta:{ ...,postId } }
//
// The backend (verseService.createAestheticPost) re-validates and re-forces the
// Reader semantics behind the server-side manifest guard, so this composer is a
// thin, honest client over the proven contract.

import { useMemo, useState } from "react";
import { X, Check, Loader2, Star } from "lucide-react";
import axios from "../../../axios.jsx";
import { slugifyTopic } from "./readerWork.js";

const CREATE_ENDPOINT = "/verses/aesthetic/posts/create";
const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";

const VISIBILITY = [
  { value: "public", label: "Public" },
  { value: "followers", label: "Members" },
  { value: "private", label: "Private" },
];

const TITLE_MAX = 200;
const EXCERPT_MAX = 1200;
const BODY_MAX = 2000;

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

export default function ReaderComposer({
  verseId,
  verseType,
  mode = "create",
  seedWork = null,
  topicPresets = [],
  resources = [],
  canFeature = false,
  onCancel,
  onSaved,
}) {
  const isEdit = mode === "edit" && seedWork?.id;
  const [title, setTitle] = useState(seedWork?.title || "");
  const [excerpt, setExcerpt] = useState(seedWork?.excerpt || "");
  const [body, setBody] = useState(seedWork?.body || "");
  const [topic, setTopic] = useState(seedWork?.topic && seedWork.topic !== "Unfiled" ? seedWork.topic : "");
  const [visibility, setVisibility] = useState(seedWork?.visibility || "public");
  const [sourceLabel, setSourceLabel] = useState(seedWork?.sourceLabel || "");
  const [featured, setFeatured] = useState(Boolean(seedWork?.featured));
  const [resourceIds, setResourceIds] = useState(
    Array.isArray(seedWork?.resourceIds) ? seedWork.resourceIds.map(String) : []
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const canSubmit = useMemo(() => title.trim().length > 0 && !busy, [title, busy]);

  const toggleResource = (id) => {
    const key = String(id);
    setResourceIds((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const submit = async () => {
    const cleanTitle = title.trim().slice(0, TITLE_MAX);
    if (!cleanTitle) {
      setError("A title is required.");
      return;
    }
    setBusy(true);
    setError("");

    const topicValue = topic.trim().slice(0, 80);
    const reader = {
      kind: "work",
      title: cleanTitle,
      excerpt: excerpt.trim().slice(0, EXCERPT_MAX),
      topic: topicValue,
      topicKey: topicValue ? slugifyTopic(topicValue) : "",
      featured: canFeature ? Boolean(featured) : Boolean(seedWork?.featured),
      sourceLabel: sourceLabel.trim().slice(0, 120),
      resourceIds: resourceIds.slice(0, 50),
    };

    const meta = {
      verseId,
      verseType,
      // Mode B: the body-lite / summary is the post body. Title + excerpt
      // carry the archive entry, so an empty body is fine.
      caption: body.trim().slice(0, BODY_MAX),
      visibility,
      hashtags: [],
      // Force the text-first archive semantics (the backend re-forces these too).
      contentFamily: "text_only",
      layoutFamily: "column",
      focusMode: "reader",
      reader,
    };
    if (isEdit) meta.postId = String(seedWork.id);

    const fd = new FormData();
    fd.append("meta", JSON.stringify(meta));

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
    <div className="rd-compose" data-role="reader-composer">
      <div className="ct">{isEdit ? "Edit work" : "New work"}</div>

      <div className="rd-cfield">
        <div className="cl">Title</div>
        <input
          className="rd-cinput title"
          value={title}
          maxLength={TITLE_MAX}
          placeholder="The title of this work"
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />
      </div>

      <div className="rd-cfield">
        <div className="cl">Abstract <span className="opt">deck / summary</span></div>
        <textarea
          className="rd-cinput abstract"
          value={excerpt}
          maxLength={EXCERPT_MAX}
          placeholder="A short abstract or deck that introduces the work."
          onChange={(e) => setExcerpt(e.target.value)}
        />
      </div>

      <div className="rd-cfield">
        <div className="cl">Body <span className="opt">optional · body-lite</span></div>
        <textarea
          className="rd-cinput body"
          value={body}
          maxLength={BODY_MAX}
          placeholder="Write the body of the work, or leave it to the attached paper / PDF below."
          onChange={(e) => setBody(e.target.value)}
        />
      </div>

      <div className="rd-crow">
        <div className="rd-cfield">
          <div className="cl">Topic</div>
          <input
            className="rd-cinput"
            value={topic}
            list="rd-topic-presets"
            placeholder="Unfiled"
            maxLength={80}
            onChange={(e) => setTopic(e.target.value)}
          />
          <datalist id="rd-topic-presets">
            {topicPresets.map((t) => <option key={t} value={t} />)}
          </datalist>
        </div>
        <div className="rd-cfield">
          <div className="cl">Visibility</div>
          <div className="rd-seg" role="group" aria-label="Visibility">
            {VISIBILITY.map((v) => (
              <button
                key={v.value}
                type="button"
                className={visibility === v.value ? "on" : ""}
                onClick={() => setVisibility(v.value)}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rd-cfield">
        <div className="cl">Source label <span className="opt">optional</span></div>
        <input
          className="rd-cinput"
          value={sourceLabel}
          placeholder="e.g. Journal of Field Notes, Vol. 2"
          maxLength={120}
          onChange={(e) => setSourceLabel(e.target.value)}
        />
      </div>

      {attachable.length > 0 ? (
        <div className="rd-cfield">
          <div className="cl">Attach references <span className="opt">from the shelf</span></div>
          {attachable.map((r) => {
            const id = String(r.id);
            const checked = resourceIds.includes(id);
            return (
              <label key={id} className="rd-attach">
                <input type="checkbox" checked={checked} onChange={() => toggleResource(id)} />
                <span className="info">
                  <span className="t">{String(r.title || r.label || "Reference").trim()}</span>
                </span>
                <span className="rd-railref ty" style={{ border: "none", padding: 0 }}>
                  {resourceType(r)}
                </span>
              </label>
            );
          })}
        </div>
      ) : null}

      {canFeature ? (
        <div className="rd-cfield">
          <button
            type="button"
            className={`rd-ghostbtn${featured ? " on" : ""}`}
            onClick={() => setFeatured((f) => !f)}
            style={featured ? { color: "var(--rd-brass)", borderColor: "var(--rd-brass)" } : undefined}
          >
            <Star size={14} strokeWidth={1.8} fill={featured ? "currentColor" : "none"} />
            {featured ? "Featured work" : "Feature this work"}
          </button>
        </div>
      ) : null}

      {error ? <div className="rd-cmsg">{error}</div> : null}

      <div className="rd-cactions">
        <button type="button" className="rd-btn" onClick={() => onCancel && onCancel()} disabled={busy}>
          <X size={15} strokeWidth={1.8} /> Cancel
        </button>
        <span className="sp" />
        <button type="button" className="rd-btn primary" onClick={submit} disabled={!canSubmit}>
          {busy ? <Loader2 size={15} className="rd-skel-spin" strokeWidth={2} /> : <Check size={15} strokeWidth={2} />}
          {isEdit ? "Save changes" : "Publish work"}
        </button>
      </div>
    </div>
  );
}
