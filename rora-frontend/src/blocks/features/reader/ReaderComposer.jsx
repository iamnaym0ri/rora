import NativeFileInput from "../../../platform/NativeFileInput.jsx";
// Reader work editor — controlled presentation only. The recipe Runtime Model
// owns the draft, dirty state, network calls, conflicts, and retry keys.

import { useId, useMemo } from "react";
import { Check, FileText, Loader2, Trash2, Upload, X } from "lucide-react";
import ErrorToast from "../../../platform/ErrorToast.jsx";

const WORK_FILE_MAX_BYTES = 12 * 1024 * 1024;
const WORK_FILE_ACCEPT = [
  "application/pdf", "text/plain", "text/markdown", "text/csv", "application/json",
  "image/jpeg", "image/png", "image/webp", "image/gif",
].join(",");
const TEXT_WORK_MIME = new Set(["text/plain", "text/markdown", "text/csv", "application/json"]);
const ALLOWED_WORK_MIME = new Set(WORK_FILE_ACCEPT.split(","));

function formatFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 102.4) / 10} KB`;
  return `${Math.round(size / 1024 / 102.4) / 10} MB`;
}

function titleFromFilename(filename) {
  return String(filename || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

const VISIBILITY = [
  { value: "public", label: "Public" },
  { value: "followers", label: "Members" },
  { value: "private", label: "Private" },
];

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

export default function ReaderComposer({
  mode = "create",
  draft,
  topicPresets = [],
  resources = [],
  busy = false,
  offline = false,
  error = "",
  onChange,
  onCancel,
  onSubmit,
}) {
  const isEdit = mode === "edit";
  const uid = useId();
  const attachable = useMemo(() => resources.filter((resource) => resource?.id), [resources]);
  if (!draft) return null;

  const chosenFile = draft.workFile || draft.workFileStage?.source || null;
  const field = (name) => `${uid}-${name}`;
  const messageIds = [offline ? field("offline") : null].filter(Boolean).join(" ");
  const patch = (key, value) => onChange?.({ ...draft, [key]: value });
  const toggleResource = (id) => {
    const key = String(id);
    const current = Array.isArray(draft.resourceIds) ? draft.resourceIds.map(String) : [];
    patch("resourceIds", current.includes(key) ? current.filter((value) => value !== key) : [...current, key]);
  };
  const chooseWorkFile = async (event) => {
    const file = event.target.files?.[0] || null;
    // Let the same file be selected again after removal or validation failure.
    event.target.value = "";
    if (!file) return;
    const mime = String(file.type || "").toLowerCase();
    if (!ALLOWED_WORK_MIME.has(mime)) {
      onChange?.({
        ...draft,
        workFile: draft.workFile || null,
        workFileNote: draft.workFileNote || "",
        workFileError: "Choose a PDF, text, Markdown, CSV, JSON, JPG, PNG, WebP, or GIF file.",
      });
      return;
    }
    if (Number(file.size) > WORK_FILE_MAX_BYTES) {
      onChange?.({
        ...draft,
        workFile: draft.workFile || null,
        workFileNote: draft.workFileNote || "",
        workFileError: "That file is larger than the 12 MB upload limit.",
      });
      return;
    }

    const next = {
      ...draft,
      workFile: file,
      workFileRefusal: null,
      workFileError: "",
      workFileNote: "This file will be attached to the work.",
    };
    if (!String(next.title || "").trim()) next.title = titleFromFilename(file.name);

    // Plain-text formats can become the Reader body without a paste. Existing
    // authored body text is never overwritten; in that case the file is simply
    // preserved as the attached full work.
    if (TEXT_WORK_MIME.has(mime) && !String(next.body || "").trim()) {
      try {
        const text = await file.text();
        if (text.length <= 250000) {
          next.body = text;
          next.workFileNote = "Text imported into the Body. The original file will also be attached when published.";
        } else {
          next.workFileNote = "The text exceeds the Body limit, so it will be attached as the full work without being pasted into the Body.";
        }
      } catch {
        next.workFileNote = "The text could not be read locally, but the original file can still be uploaded as the full work.";
      }
    } else if (TEXT_WORK_MIME.has(mime)) {
      next.workFileNote = "The existing Body was kept. This file will be uploaded as the attached full work.";
    }
    onChange?.(next);
  };
  const canSubmit = String(draft.title || "").trim().length > 0 && !busy && !offline && !draft.workFileRefusal;

  return (
    <div className="rd-compose" data-role="reader-composer">
      <h2 className="ct">{isEdit ? "Edit work" : "New work"}</h2>

      <fieldset className="rd-compose-fields" disabled={busy || Boolean(draft.publishAttempt)}>
      <div className="rd-cfield">
        <label className="cl" htmlFor={field("title")}>Title</label>
        <input id={field("title")} className="rd-cinput title" value={draft.title} maxLength={200} required
          aria-describedby={messageIds || undefined}
          placeholder="The title of this work" onChange={(event) => patch("title", event.target.value)} autoFocus />
      </div>

      <div className="rd-cfield">
        <label className="cl" htmlFor={field("excerpt")}>Abstract <span className="opt">deck / summary</span></label>
        <textarea id={field("excerpt")} className="rd-cinput abstract" value={draft.excerpt} maxLength={1200}
          placeholder="A short abstract or deck that introduces the work."
          onChange={(event) => patch("excerpt", event.target.value)} />
      </div>

      <div className="rd-cfield">
        <span className="cl" id={field("work-file-label")}>Work file <span className="opt">instead of pasting</span></span>
        <div className={`rd-workfile${chosenFile ? " has-file" : ""}`}>
          <label className="rd-workfile-pick" htmlFor={field("work-file")}>
            <NativeFileInput id={field("work-file")} type="file" accept={WORK_FILE_ACCEPT} disabled={busy}
              aria-labelledby={field("work-file-label")} aria-describedby={field("work-file-hint")}
              onChange={chooseWorkFile} data-role="reader-work-file-input" />
            {chosenFile ? <FileText size={20} strokeWidth={1.7} aria-hidden="true" />
              : <Upload size={20} strokeWidth={1.7} aria-hidden="true" />}
            <span className="info">
              <span className="t">{chosenFile ? chosenFile.name : "Choose a PDF, text file, or image"}</span>
              <span className="d">{chosenFile
                ? `${String(chosenFile.type || "file")} · ${formatFileSize(chosenFile.size)}`
                : "PDF, TXT, Markdown, CSV, JSON, JPG, PNG, WebP, or GIF · 12 MB max"}</span>
            </span>
            <span className="pick">{chosenFile ? "Replace" : "Choose file"}</span>
          </label>
          {chosenFile || draft.workFileRefusal ? (
            <button type="button" className="rd-workfile-remove" disabled={busy}
              aria-label={chosenFile ? `Remove ${chosenFile.name}` : "Remove refused file"} onClick={() => onChange?.({
                ...draft, workFile: null, workFileStage: null, workFileRefusal: null, workFileError: "", workFileNote: "",
              })}>
              <Trash2 size={15} strokeWidth={1.8} aria-hidden="true" /> Remove
            </button>
          ) : null}
        </div>
        <p className="hint" id={field("work-file-hint")}>
          {draft.visibility === "public"
            ? "Only publish files that are safe to share openly. Work files open through an access link."
            : "Member and private work files use permission-gated, short-lived access links."}
        </p>
        {draft.workFileError ? <p className="rd-cmsg" role="alert">{draft.workFileError}</p> : null}
        {draft.workFileNote ? <p className="rd-cmsg ok" role="status">{draft.workFileNote}</p> : null}
      </div>

      <div className="rd-cfield">
        <label className="cl" htmlFor={field("body")}>Body <span className="opt">optional with a file</span></label>
        <textarea id={field("body")} className="rd-cinput body" value={draft.body} maxLength={250000}
          placeholder="Write here, paste the work, or upload a file above. Paragraph breaks become the reading rhythm."
          onChange={(event) => patch("body", event.target.value)} />
      </div>

      <div className="rd-cfield">
        {isEdit ? (
          <p className="rd-cmsg warn" role="note">
            Discussion is {draft.discussionEnabled ? "open" : "closed"} for this published work and cannot be changed in Reader v1.
          </p>
        ) : (
          <label className="rd-attach discussion-choice">
            <input type="checkbox" checked={draft.discussionEnabled === true}
              onChange={(event) => patch("discussionEnabled", event.target.checked)} />
            <span className="info"><span className="t">Open a discussion for this work</span>
              <span className="d">This choice is fixed after publication in Reader v1.</span></span>
          </label>
        )}
      </div>

      <div className="rd-crow">
        <div className="rd-cfield">
          <label className="cl" htmlFor={field("topic")}>Topic</label>
          <input id={field("topic")} className="rd-cinput" value={draft.topic} list="rd-topic-presets" placeholder="Unfiled"
            maxLength={80} onChange={(event) => patch("topic", event.target.value)} />
          <datalist id="rd-topic-presets">
            {topicPresets.map((topic) => <option key={topic} value={topic} />)}
          </datalist>
        </div>
        <div className="rd-cfield">
          <span className="cl" id={field("vis")}>Visibility</span>
          <div className="rd-seg" role="group" aria-labelledby={field("vis")}>
            {VISIBILITY.map((item) => (
              <button key={item.value} type="button" className={draft.visibility === item.value ? "on" : ""}
                aria-pressed={draft.visibility === item.value}
                onClick={() => patch("visibility", item.value)}>{item.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="rd-cfield">
        <label className="cl" htmlFor={field("source")}>Source label <span className="opt">optional</span></label>
        <input id={field("source")} className="rd-cinput" value={draft.sourceLabel} maxLength={120}
          placeholder="e.g. Journal of Field Notes, Vol. 2"
          onChange={(event) => patch("sourceLabel", event.target.value)} />
      </div>

      {attachable.length ? (
        <fieldset className="rd-cfield rd-cattach">
          <legend className="cl">Attach references <span className="opt">from the shelf</span></legend>
          {attachable.map((resource) => {
            const id = String(resource.id);
            const checked = (draft.resourceIds || []).map(String).includes(id);
            return (
              <label key={id} className="rd-attach">
                <input type="checkbox" checked={checked} onChange={() => toggleResource(id)} />
                <span className="info"><span className="t">{String(resource.title || resource.label || "Reference")}</span></span>
                <span className="ty">{resourceType(resource)}</span>
              </label>
            );
          })}
        </fieldset>
      ) : null}

      </fieldset>
      {draft.publishAttempt ? <p className="rd-cmsg warn" role="status">Your original publication is kept while its outcome is checked. It will not be sent again.</p> : null}
      {offline ? (
        <p className="rd-cmsg warn" id={field("offline")} role="status">
          You are offline. Your draft is preserved here and can be saved once you reconnect.
        </p>
      ) : null}
      <ErrorToast message={error} id="reader-composer-error" />

      <div className="rd-cactions">
        <button type="button" className="rd-btn" onClick={onCancel} disabled={busy}>
          <X size={15} strokeWidth={1.8} aria-hidden="true" /><span className="rd-utility-label">Cancel</span>
        </button>
        <span className="sp" />
        <button type="button" className="rd-btn primary" onClick={onSubmit} disabled={!canSubmit} aria-busy={busy || undefined}>
          {busy ? <Loader2 size={15} className="rd-skel-spin" strokeWidth={2} aria-hidden="true" /> : <Check size={15} strokeWidth={2} aria-hidden="true" />}
          {busy ? "Saving…" : isEdit ? "Save changes" : draft.publishAttempt ? "Check publication" : "Publish work"}
        </button>
      </div>
    </div>
  );
}
