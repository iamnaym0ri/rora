// Reader work editor — controlled presentation only. The recipe Runtime Model
// owns the draft, dirty state, network calls, conflicts, and retry keys.

import { useId, useMemo } from "react";
import { Check, Loader2, X } from "lucide-react";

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

  const field = (name) => `${uid}-${name}`;
  const messageIds = [offline ? field("offline") : null, error ? field("error") : null].filter(Boolean).join(" ");
  const patch = (key, value) => onChange?.({ ...draft, [key]: value });
  const toggleResource = (id) => {
    const key = String(id);
    const current = Array.isArray(draft.resourceIds) ? draft.resourceIds.map(String) : [];
    patch("resourceIds", current.includes(key) ? current.filter((value) => value !== key) : [...current, key]);
  };
  const canSubmit = String(draft.title || "").trim().length > 0 && !busy && !offline;

  return (
    <div className="rd-compose" data-role="reader-composer">
      <h2 className="ct">{isEdit ? "Edit work" : "New work"}</h2>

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
        <label className="cl" htmlFor={field("body")}>Body <span className="opt">optional · body-lite</span></label>
        <textarea id={field("body")} className="rd-cinput body" value={draft.body} maxLength={2000}
          placeholder="Write the body of the work, or leave it to an attached paper or PDF."
          onChange={(event) => patch("body", event.target.value)} />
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

      {offline ? (
        <p className="rd-cmsg warn" id={field("offline")} role="status">
          You are offline. Your draft is preserved here and can be saved once you reconnect.
        </p>
      ) : null}
      {error ? <p className="rd-cmsg" id={field("error")} role="alert">{error}</p> : null}

      <div className="rd-cactions">
        <button type="button" className="rd-btn" onClick={onCancel} disabled={busy}>
          <X size={15} strokeWidth={1.8} aria-hidden="true" /> Cancel
        </button>
        <span className="sp" />
        <button type="button" className="rd-btn primary" onClick={onSubmit} disabled={!canSubmit} aria-busy={busy || undefined}>
          {busy ? <Loader2 size={15} className="rd-skel-spin" strokeWidth={2} aria-hidden="true" /> : <Check size={15} strokeWidth={2} aria-hidden="true" />}
          {busy ? "Saving…" : isEdit ? "Save changes" : "Publish work"}
        </button>
      </div>
    </div>
  );
}
