// HYBRID CLUB — Single-room lounge shell for the soft-presence recipes
// (Hearth / Open Hours).
//
// PHASE 2 (Prompt Engine): the prompt area renders the LIVE prompt from
// verse_prompts by verseId (via usePromptEngine).
//
// PHASE 3 (Hearth Core): the Mood Band renders the LIVE ambient mood from
// verse_ambient_state by verseId and tints the room through the bounded
// `--hc-ambient-*` token overrides resolved server-side (never raw literals).
// The presence row + trace stream render LIVE presence traces from
// verse_presence_traces by verseId, a member can leave a check-in/wave/note,
// and the owner can set the mood. Both fetch live rows via useHearthCore →
// /verses/:id/hearth/lounge; NEITHER renders the manifest seed as a live row.
// PHASE 5/6 (Open Hours): the cadence + Open Hours GA surface renders the
// live ritual, countdown, This Week, archive, streak, featured response, and
// broadcast sampling from /verses/:id/open-hours/today.
import { useEffect, useState } from "react";
import { Archive, CalendarDays, Check, Clock, EyeOff, Link2, Pause, Pencil, Pin, PinOff, Play, Send, ShieldCheck, SkipForward, Sparkles, StickyNote, Trash2, Trophy, UserPlus } from "lucide-react";
import { useVerse } from "../../verseContext.js";
import { usePromptEngine } from "./usePromptEngine.js";
import { useHearthCore } from "./useHearthCore.js";
import { useOpenHoursCadence } from "./useOpenHoursCadence.js";
import OpenHoursResourceMaterials from "./OpenHoursResourceMaterials.jsx";
import HearthRoomMaterials from "./HearthRoomMaterials.jsx";
import "../../verse-hybrid-club.css";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatClock(time) {
  const m = /^([0-9]{1,2}):([0-9]{2})$/.exec(String(time || ""));
  if (!m) return String(time || "");
  let h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return min === "00" ? `${h}${ampm}` : `${h}:${min}${ampm}`;
}

function cadenceSummary(cadence) {
  if (!cadence) return "";
  const at = formatClock(cadence.openTime);
  if (cadence.recurrenceKind === "weekly") {
    const days = Array.isArray(cadence.daysOfWeek) ? cadence.daysOfWeek.map((d) => WEEKDAY_LABELS[d]).filter(Boolean).join(" · ") : "";
    return `Weekly · ${days || "—"} · ${at}`;
  }
  return `Daily · ${at}`;
}

function initialOf(name) {
  const t = String(name || "").trim();
  return t ? t.slice(0, 1).toUpperCase() : "?";
}

function responseText(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  return String(value.text ?? value.option ?? "");
}

function formatShortDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function dropTitle(drop) {
  if (!drop) return "";
  if (drop.kind === "link") return drop.body || drop.url || "Shared link";
  return drop.body || "Room note";
}

function tracePreview(t, selfName) {
  if (!t) return "";
  if (t.kind === "note" && t.note) return t.note;
  return traceLabel(t, selfName);
}

function supportItems(supportState) {
  if (!supportState || typeof supportState !== "object") return [];
  return [
    supportState.presence,
    supportState.prompt,
    supportState.ambient,
    supportState.trace,
    supportState.softComposer,
    supportState.pinnedDrop,
    supportState.moderation,
    supportState.inviteJoin,
  ].filter(Boolean);
}

function openHoursSupportItems(supportState) {
  if (!supportState || typeof supportState !== "object") return [];
  return [
    supportState.cadence,
    supportState.scheduler,
    supportState.reminders,
    supportState.schedule,
    supportState.openHoursArchive,
    supportState.openHoursStreaks,
    supportState.featuredResponse,
    supportState.broadcast,
  ].filter(Boolean);
}

// ─── Shape-aware response input (Phase 2) ────────────────────────────────────
function ResponseInput({ prompt, viewerResponse, busy, onSubmit }) {
  const shape = prompt.responseShape;
  const existing = responseText(viewerResponse?.value);
  const [text, setText] = useState(existing);
  const [touched, setTouched] = useState(false);

  if (shape === "one_tap") {
    const selected = viewerResponse ? responseText(viewerResponse.value) : null;
    return (
      <div className="v-hc-prompt-options" role="group" aria-label="Pick an answer">
        {(prompt.responseOptions || []).map((opt) => {
          const active = selected != null && selected.toLowerCase() === opt.key.toLowerCase();
          return (
            <button
              key={opt.key}
              type="button"
              className="v-hc-option-btn"
              data-active={active ? "true" : "false"}
              disabled={busy}
              aria-pressed={active}
              onClick={() => onSubmit({ option: opt.key })}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  const limit = shape === "word" ? 60 : 280;
  const value = touched ? text : existing;
  const trimmed = String(value || "").trim();
  return (
    <form
      className="v-hc-prompt-respond"
      onSubmit={(e) => {
        e.preventDefault();
        if (!trimmed || busy) return;
        onSubmit({ text: trimmed });
      }}
    >
      <label className="v-hc-visually-hidden" htmlFor={`v-hc-resp-${prompt.id}`}>
        {shape === "word" ? "Your one-word answer" : "Your answer"}
      </label>
      <input
        id={`v-hc-resp-${prompt.id}`}
        className="v-hc-prompt-input"
        type="text"
        maxLength={limit}
        placeholder={shape === "word" ? "one word…" : "a short answer…"}
        value={value}
        disabled={busy}
        onChange={(e) => { setTouched(true); setText(e.target.value); }}
      />
      <button type="submit" className="v-hc-btn primary" disabled={busy || !trimmed}>
        {viewerResponse ? "Update" : "Answer"}
      </button>
    </form>
  );
}

// ─── Live prompt card (Phase 2) ──────────────────────────────────────────────
function PromptCard({ pe, canManage, canPin, onPinResponse, pinLabel = "Pin answer" }) {
  const { data, loading, error, busy, respond, react, deleteResponse, refetch } = pe;
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (loading) {
    return (
      <div className="v-hc-prompt-card" data-state="loading" aria-busy="true">
        <div className="v-hc-skeleton v-hc-skeleton-line" style={{ width: "70%" }} />
        <div className="v-hc-skeleton v-hc-skeleton-line" style={{ width: "40%" }} />
      </div>
    );
  }

  if (error && !error.soft) {
    return (
      <div className="v-hc-prompt-card" data-state="error">
        <div className="v-hc-placeholder-body">{error.message || "Could not load the prompt."}</div>
        <button type="button" className="v-hc-btn" onClick={refetch}>Try again</button>
      </div>
    );
  }

  const prompt = data?.livePrompt || null;

  if (!prompt) {
    return (
      <div className="v-hc-prompt-card" data-state="empty">
        <div className="v-hc-prompt-empty-title">No live prompt yet</div>
        <div className="v-hc-placeholder-body">
          {canManage
            ? "Ask the room one small thing — it’s the lowest-cost way to start the conversation."
            : "The host hasn’t opened a prompt yet. Check back soon."}
        </div>
      </div>
    );
  }

  const viewerResponse = data?.viewerResponse || null;
  const recent = data?.recentResponses || [];
  const reactions = data?.reactions || {};

  return (
    <div className="v-hc-prompt-card" data-state="live">
      <div className="v-hc-prompt-text">{prompt.text}</div>

      <ResponseInput
        prompt={prompt}
        viewerResponse={viewerResponse}
        busy={busy}
        onSubmit={(value) => respond(prompt.id, value).catch(() => {})}
      />

      {viewerResponse && (
        <div className="v-hc-your-answer">
          <span>You answered — “{responseText(viewerResponse.value)}”.{viewerResponse.editedAt ? " (edited)" : ""} Edit above anytime.</span>
          {confirmRemove ? (
            <span className="v-hc-row-actions" aria-label="Confirm answer removal">
              <button type="button" className="v-hc-btn" disabled={busy} onClick={() => setConfirmRemove(false)}>Keep</button>
              <button type="button" className="v-hc-btn danger" disabled={busy} onClick={() => deleteResponse(viewerResponse.id).then(() => setConfirmRemove(false)).catch(() => {})}>Remove</button>
            </span>
          ) : (
            <button type="button" className="v-hc-icon-btn" disabled={busy} aria-label="Remove your answer" title="Remove your answer" onClick={() => setConfirmRemove(true)}>
              <Trash2 size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="v-hc-prompt-meta">
        <span>{data.responseCount || 0} {data.responseCount === 1 ? "answer" : "answers"} so far</span>
      </div>

      {recent.length > 0 && (
        <ul className="v-hc-response-stream">
          {recent.map((r) => {
            const rx = reactions[String(r.id)] || { count: 0, viewerReacted: false };
            return (
              <li className="v-hc-response-row" key={r.id} data-own={r.isOwn ? "true" : "false"}>
                <span className="v-hc-response-value">{responseText(r.value) || "—"}{r.editedAt ? <em className="v-hc-edited-mark"> (edited)</em> : null}</span>
                <span className="v-hc-row-actions">
                  {canPin && (
                    <button
                      type="button"
                      className="v-hc-icon-btn"
                      disabled={busy}
                      aria-label={pinLabel}
                      title={pinLabel}
                      onClick={() => onPinResponse && onPinResponse(r).catch(() => {})}
                    >
                      <Pin size={14} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="v-hc-react-btn"
                    data-reacted={rx.viewerReacted ? "true" : "false"}
                    disabled={busy}
                    aria-pressed={rx.viewerReacted}
                    aria-label={rx.viewerReacted ? "Remove your reaction" : "React to this answer"}
                    onClick={() => react(r.id).catch(() => {})}
                  >
                    ♥ {rx.count > 0 ? rx.count : ""}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ─── Owner create affordance (prompt empty state, Phase 2) ───────────────────
function OwnerStarter({ pe, suggestedPrompts }) {
  const { busy, createPrompt, acceptSuggested } = pe;
  const [text, setText] = useState("");
  const trimmed = text.trim();
  return (
    <div className="v-hc-owner-starter">
      {suggestedPrompts.length > 0 && (
        <div className="v-hc-suggested">
          <div className="v-hc-suggested-label">Or start with a suggestion</div>
          <div className="v-hc-suggested-list">
            {suggestedPrompts.map((s, i) => (
              <button
                key={`${s.text}-${i}`}
                type="button"
                className="v-hc-suggested-chip"
                disabled={busy}
                onClick={() => acceptSuggested({ text: s.text, shape: s.shape }).catch(() => {})}
              >
                {s.text}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="v-hc-prompt-respond"
        onSubmit={(e) => {
          e.preventDefault();
          if (!trimmed || busy) return;
          createPrompt({ text: trimmed, responseShape: "short_text", responseOptions: [] })
            .then(() => setText(""))
            .catch(() => {});
        }}
      >
        <label className="v-hc-visually-hidden" htmlFor="v-hc-owner-new-prompt">Write the first prompt</label>
        <input
          id="v-hc-owner-new-prompt"
          className="v-hc-prompt-input"
          type="text"
          maxLength={400}
          placeholder="What's the smallest good thing today?"
          value={text}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="v-hc-btn primary" disabled={busy || !trimmed}>Open prompt</button>
      </form>
    </div>
  );
}

// ─── Set-mood form (owner, Phase 3) ──────────────────────────────────────────
function SetMoodForm({ hc, suggestedMoods, current, onDone }) {
  const { busy, setMood } = hc;
  const [label, setLabel] = useState(current?.label || "");
  const [warmth, setWarmth] = useState(current?.warmth != null ? current.warmth : 70);
  const trimmed = label.trim();
  const submit = (payload) =>
    setMood(payload).then(() => onDone && onDone()).catch(() => {});
  return (
    <div className="v-hc-mood-form">
      {suggestedMoods.length > 0 && (
        <div className="v-hc-suggested-list" data-role="suggested-moods">
          {suggestedMoods.map((m, i) => (
            <button
              key={`${m.label}-${i}`}
              type="button"
              className="v-hc-suggested-chip"
              disabled={busy}
              onClick={() => submit({ label: m.label, warmth: m.warmth })}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
      <form
        className="v-hc-mood-form-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!trimmed || busy) return;
          submit({ label: trimmed, warmth });
        }}
      >
        <label className="v-hc-visually-hidden" htmlFor="v-hc-mood-label">A word for the room</label>
        <input
          id="v-hc-mood-label"
          className="v-hc-prompt-input"
          type="text"
          maxLength={60}
          placeholder="slow & golden…"
          value={label}
          disabled={busy}
          onChange={(e) => setLabel(e.target.value)}
        />
        <label className="v-hc-mood-warmth" title="Warmth">
          <span className="v-hc-visually-hidden">Warmth</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={warmth}
            disabled={busy}
            onChange={(e) => setWarmth(Number(e.target.value))}
            aria-label="Room warmth"
          />
        </label>
        <button type="submit" className="v-hc-btn primary" disabled={busy || !trimmed}>Set</button>
      </form>
    </div>
  );
}

// ─── Mood Band (Phase 3 live ambient) ────────────────────────────────────────
function MoodBand({ hc, isOpenHours, fallbackLabel, suggestedMoods, canManage }) {
  const [editing, setEditing] = useState(false);
  const ambient = hc.data?.ambient?.state || null;

  // Open Hours' weekly Theme UI is out of Phase 3 scope — keep an honest band.
  if (isOpenHours) {
    return (
      <section className="v-hc-mood" data-role="ambient-band" data-kind="theme" data-scaffold="true">
        <div className="v-hc-mood-label">
          {fallbackLabel ? `This week — ${fallbackLabel}` : "The room's theme appears here"}
        </div>
        <div className="v-hc-mood-sub">Weekly theme · set by the host (live in a later phase)</div>
      </section>
    );
  }

  return (
    <section className="v-hc-mood" data-role="ambient-band" data-kind="mood" data-live={ambient ? "true" : "false"}>
      <div className="v-hc-mood-label">
        {ambient
          ? <>Tonight the room feels — <em>{ambient.label}</em></>
          : "The room’s mood isn’t set yet"}
      </div>
      <div className="v-hc-mood-sub">
        <span>{ambient ? "Room mood" : (canManage ? "Set the first mood to light the room" : "The host will set the mood soon")}</span>
        {canManage && (
          <button
            type="button"
            className="v-hc-mood-set-btn"
            disabled={hc.busy}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "Close" : (ambient ? "Change the mood" : "Set the mood")}
          </button>
        )}
      </div>
      {editing && canManage && (
        <SetMoodForm hc={hc} suggestedMoods={suggestedMoods} current={ambient} onDone={() => setEditing(false)} />
      )}
    </section>
  );
}

function traceLabel(t, selfName) {
  const who = t.isOwn ? (selfName || "You") : "Someone";
  if (t.kind === "check_in") return `${who} checked in`;
  if (t.kind === "wave") return `${who} waved`;
  if (t.kind === "note") return t.note ? `${who} left — “${t.note}”` : `${who} left a note`;
  if (t.kind === "reaction") return `${who} reacted`;
  return `${who} left a trace`;
}

// ─── Leave-trace control (member, Phase 3) ───────────────────────────────────
function LeaveTraceControl({ hc }) {
  const { busy, leaveTrace } = hc;
  const [note, setNote] = useState("");
  const trimmed = note.trim();
  return (
    <div className="v-hc-trace-actions">
      <div className="v-hc-trace-quick">
        <button type="button" className="v-hc-btn" disabled={busy} onClick={() => leaveTrace({ kind: "check_in" }).catch(() => {})}>
          Check in
        </button>
        <button type="button" className="v-hc-btn" disabled={busy} onClick={() => leaveTrace({ kind: "wave" }).catch(() => {})}>
          Wave 👋
        </button>
      </div>
      <form
        className="v-hc-prompt-respond"
        onSubmit={(e) => {
          e.preventDefault();
          if (!trimmed || busy) return;
          leaveTrace({ kind: "note", note: trimmed }).then(() => setNote("")).catch(() => {});
        }}
      >
        <label className="v-hc-visually-hidden" htmlFor="v-hc-trace-note">Leave a soft note</label>
        <input
          id="v-hc-trace-note"
          className="v-hc-prompt-input"
          type="text"
          maxLength={200}
          placeholder="leave a thought…"
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" className="v-hc-btn" disabled={busy || !trimmed}>Leave</button>
      </form>
    </div>
  );
}

// ─── Presence + Trace stream (Phase 3 live) ──────────────────────────────────
function PresenceTraces({ hc, selfName, role, canManage, onPinTrace }) {
  const presence = hc.data?.presence || null;
  const viewer = hc.data?.viewer || {};
  const recent = presence?.recentTraces || [];
  const activeCount = presence?.activeMemberCount ?? null;
  const canLeave = viewer.canLeaveTrace === true;
  const [editing, setEditing] = useState(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  return (
    <section className="v-hc-section" data-role="presence">
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Around now</span>
        <span className="v-hc-phase-tag" data-live="true">
          {activeCount != null ? `${activeCount} ${activeCount === 1 ? "member" : "members"}` : "Presence"}
        </span>
      </div>

      <div className="v-hc-presence">
        <span className="v-hc-presence-chip" data-role="self-presence">
          <span className="v-hc-avatar" aria-hidden="true">{initialOf(selfName)}</span>
          <span>{selfName}</span>
          {(role === "owner" || role === "mod") && (
            <span className="v-hc-presence-role">{role}</span>
          )}
        </span>
      </div>

      {canLeave && <LeaveTraceControl hc={hc} />}

      {recent.length > 0 ? (
        <ul className="v-hc-trace-stream" data-role="trace-stream">
          {recent.map((t) => (
            <li className="v-hc-trace-item" key={t.id} data-own={t.isOwn ? "true" : "false"} data-kind={t.kind}>
              <span className="v-hc-trace-dot" aria-hidden="true" />
              {editing?.id === t.id ? (
                <form
                  className="v-hc-inline-edit"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const note = editing.note.trim();
                    if (!note || hc.busy) return;
                    hc.editTrace(t.id, { note }).then(() => setEditing(null)).catch(() => {});
                  }}
                >
                  <input className="v-hc-prompt-input" maxLength={200} value={editing.note} disabled={hc.busy} onChange={(event) => setEditing({ id: t.id, note: event.target.value })} />
                  <button type="submit" className="v-hc-btn" disabled={hc.busy || !editing.note.trim()}>Save</button>
                  <button type="button" className="v-hc-btn" disabled={hc.busy} onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : (
                <span className="v-hc-trace-text">{traceLabel(t, selfName)}{t.editedAt ? <em className="v-hc-edited-mark"> (edited)</em> : null}</span>
              )}
              {t.featured && <span className="v-hc-trace-featured" title="Featured">★</span>}
              {t.isOwn && editing?.id !== t.id && (
                <span className="v-hc-row-actions">
                  {t.note ? (
                    <button type="button" className="v-hc-icon-btn" disabled={hc.busy} aria-label="Edit your trace" title="Edit your trace" onClick={() => setEditing({ id: t.id, note: t.note || "" })}>
                      <Pencil size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                  {confirmRemoveId === t.id ? (
                    <>
                      <button type="button" className="v-hc-btn compact" disabled={hc.busy} onClick={() => setConfirmRemoveId(null)}>Keep</button>
                      <button type="button" className="v-hc-btn compact danger" disabled={hc.busy} onClick={() => hc.deleteTrace(t.id).then(() => setConfirmRemoveId(null)).catch(() => {})}>Remove</button>
                    </>
                  ) : (
                    <button type="button" className="v-hc-icon-btn" disabled={hc.busy} aria-label="Remove your trace" title="Remove your trace" onClick={() => setConfirmRemoveId(t.id)}>
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  )}
                </span>
              )}
              {canManage && (
                <button
                  type="button"
                  className="v-hc-icon-btn"
                  disabled={hc.busy}
                  aria-label="Pin trace"
                  title="Pin trace"
                  onClick={() => onPinTrace && onPinTrace(t).catch(() => {})}
                >
                  <Pin size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="v-hc-placeholder-body" data-role="trace-empty">
          Quiet for now. {canLeave ? "Leave a trace and the room remembers you passed through." : "Traces left here fade gently over time."}
        </div>
      )}
    </section>
  );
}

function PinnedDrop({ hc, canManage }) {
  const pinned = hc.data?.pinnedDrop || {};
  const pin = pinned.pin || null;
  const target = pinned.target || null;
  const object = target?.object || null;

  if (hc.loading) {
    return (
      <section className="v-hc-section v-hc-pinned-drop" data-role="pinned-drop" aria-busy="true">
        <div className="v-hc-skeleton v-hc-skeleton-line" style={{ width: "52%" }} />
        <div className="v-hc-skeleton v-hc-skeleton-line" style={{ width: "82%" }} />
      </section>
    );
  }

  if (pinned.hiddenTarget) {
    return (
      <section className="v-hc-section v-hc-pinned-drop" data-role="pinned-drop" data-state="hidden">
        <div className="v-hc-section-head">
          <span className="v-hc-section-title">Host pinned</span>
          <span className="v-hc-phase-tag" data-live="true">Pinned Drop</span>
        </div>
        <div className="v-hc-placeholder-body">The pinned item is no longer visible.</div>
        {canManage && pin && (
          <button type="button" className="v-hc-btn" disabled={hc.busy} onClick={() => hc.unpin(pin.id).catch(() => {})}>
            <PinOff size={14} aria-hidden="true" /> Unpin
          </button>
        )}
      </section>
    );
  }

  if (!pin || !target) {
    return (
      <section className="v-hc-section v-hc-pinned-drop" data-role="pinned-drop" data-state="empty">
        <div className="v-hc-section-head">
          <span className="v-hc-section-title">Host pinned</span>
          <span className="v-hc-phase-tag" data-live="true">Pinned Drop</span>
        </div>
        <div className="v-hc-placeholder-body">
          {canManage ? "Pin a drop, answer, or trace when something should stay warm." : "Nothing is pinned yet."}
        </div>
      </section>
    );
  }

  const isLink = target.type === "hearth_drop" && object?.kind === "link";
  const primary =
    target.type === "prompt_response" ? (object.text || responseText(object.value)) :
    target.type === "presence_trace" ? tracePreview(object, object?.isOwn ? "You" : "Someone") :
    dropTitle(object);

  return (
    <section className="v-hc-section v-hc-pinned-drop" data-role="pinned-drop" data-state="live" data-target-type={target.type}>
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Host pinned</span>
        <span className="v-hc-phase-tag" data-live="true">{target.label || "Pinned Drop"}</span>
      </div>
      {target.type === "prompt_response" && object?.promptText && (
        <div className="v-hc-pin-context">{object.promptText}</div>
      )}
      <div className="v-hc-pin-body">{primary || target.summary || "Pinned item"}</div>
      {isLink && object.url && (
        <a className="v-hc-pin-link" href={object.url} target="_blank" rel="noreferrer">
          <Link2 size={14} aria-hidden="true" /> Open link
        </a>
      )}
      {canManage && (
        <button type="button" className="v-hc-btn" disabled={hc.busy} onClick={() => hc.unpin(pin.id).catch(() => {})}>
          <PinOff size={14} aria-hidden="true" /> Unpin
        </button>
      )}
    </section>
  );
}

function SoftComposer({ hc, suggestedDrops }) {
  const [kind, setKind] = useState("note");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [localError, setLocalError] = useState("");
  const viewer = hc.data?.viewer || {};
  const canDrop = viewer.canDrop === true;
  const trimmedBody = body.trim();
  const trimmedUrl = url.trim();
  const canSubmit = kind === "link" ? !!trimmedUrl : !!trimmedBody;

  const submit = (payload) =>
    hc.createDrop(payload)
      .then(() => {
        setBody("");
        setUrl("");
        setLocalError("");
      })
      .catch((err) => {
        setLocalError(err?.response?.data?.error || "Could not leave that here");
      });

  if (!canDrop) {
    return (
      <section className="v-hc-section v-hc-soft-composer" data-role="soft-composer" data-state="locked">
        <div className="v-hc-section-head">
          <span className="v-hc-kicker">Soft composer</span>
        </div>
        <div className="v-hc-placeholder-body">Join the room to leave a drop.</div>
      </section>
    );
  }

  return (
    <section className="v-hc-section v-hc-soft-composer" data-role="soft-composer">
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Soft composer</span>
        <span className="v-hc-phase-tag" data-live="true">Drops</span>
      </div>
      <div className="v-hc-kind-toggle" role="group" aria-label="Drop type">
        <button
          type="button"
          className="v-hc-kind-btn"
          data-active={kind === "note" ? "true" : "false"}
          disabled={hc.busy}
          onClick={() => setKind("note")}
          aria-pressed={kind === "note"}
        >
          <StickyNote size={14} aria-hidden="true" /> Note
        </button>
        <button
          type="button"
          className="v-hc-kind-btn"
          data-active={kind === "link" ? "true" : "false"}
          disabled={hc.busy}
          onClick={() => setKind("link")}
          aria-pressed={kind === "link"}
        >
          <Link2 size={14} aria-hidden="true" /> Link
        </button>
      </div>

      <form
        className="v-hc-soft-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSubmit || hc.busy) return;
          submit({ kind, body: trimmedBody, url: trimmedUrl || null });
        }}
      >
        <label className="v-hc-visually-hidden" htmlFor="v-hc-drop-body">Leave a thought</label>
        <input
          id="v-hc-drop-body"
          className="v-hc-prompt-input"
          type="text"
          maxLength={kind === "link" ? 180 : 280}
          placeholder={kind === "link" ? "why this link belongs here…" : "leave a thought…"}
          value={body}
          disabled={hc.busy}
          onChange={(e) => setBody(e.target.value)}
        />
        {kind === "link" && (
          <>
            <label className="v-hc-visually-hidden" htmlFor="v-hc-drop-url">Link URL</label>
            <input
              id="v-hc-drop-url"
              className="v-hc-prompt-input"
              type="url"
              maxLength={500}
              placeholder="https://"
              value={url}
              disabled={hc.busy}
              onChange={(e) => setUrl(e.target.value)}
            />
          </>
        )}
        <button type="submit" className="v-hc-btn primary" disabled={hc.busy || !canSubmit}>
          <Send size={14} aria-hidden="true" /> Drop
        </button>
      </form>

      {localError && <div className="v-hc-inline-error">{localError}</div>}

      {suggestedDrops.length > 0 && (
        <div className="v-hc-suggested" data-role="suggested-drops">
          <div className="v-hc-suggested-label">Try one</div>
          <div className="v-hc-suggested-list">
            {suggestedDrops.map((s, i) => {
              const suggestionKind = s.kind || (s.url ? "link" : "note");
              const label = s.label || s.body || s.url || "Drop";
              const slug = s.slug || s.key || null;
              return (
                <span className="v-hc-suggested-wrap" key={`${label}-${i}`}>
                  <button
                    type="button"
                    className="v-hc-suggested-chip"
                    disabled={hc.busy}
                    onClick={() => hc.acceptSuggestedDrop({ kind: suggestionKind, body: s.body || label, url: s.url || null }).catch(() => {})}
                  >
                    {suggestionKind === "link" ? <Link2 size={13} aria-hidden="true" /> : <StickyNote size={13} aria-hidden="true" />}
                    {label}
                  </button>
                  {slug && (
                    <button
                      type="button"
                      className="v-hc-icon-btn"
                      disabled={hc.busy}
                      aria-label="Dismiss suggestion"
                      title="Dismiss suggestion"
                      onClick={() => hc.dismissSuggestion(slug).catch(() => {})}
                    >
                      ×
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function DropList({ hc, canManage }) {
  const drops = Array.isArray(hc.data?.drops) ? hc.data.drops : [];
  const [editing, setEditing] = useState(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  return (
    <section className="v-hc-section" data-role="drop-list">
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Recent drops</span>
        <span className="v-hc-phase-tag" data-live="true">{drops.length}</span>
      </div>
      {drops.length > 0 ? (
        <ul className="v-hc-drop-stream">
          {drops.map((drop) => (
            <li className="v-hc-drop-item" key={drop.id} data-kind={drop.kind} data-own={drop.isOwn ? "true" : "false"}>
              <span className="v-hc-drop-icon" aria-hidden="true">
                {drop.kind === "link" ? <Link2 size={14} /> : <StickyNote size={14} />}
              </span>
              <span className="v-hc-drop-copy">
                {editing?.id === drop.id ? (
                  <form
                    className="v-hc-inline-edit is-drop"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (hc.busy || (editing.kind === "note" ? !editing.body.trim() : !editing.url.trim())) return;
                      hc.editDrop(drop.id, { kind: editing.kind, body: editing.body.trim() || null, url: editing.url.trim() || null }).then(() => setEditing(null)).catch(() => {});
                    }}
                  >
                    <input className="v-hc-prompt-input" maxLength={editing.kind === "link" ? 180 : 280} value={editing.body} disabled={hc.busy} placeholder={editing.kind === "link" ? "Link label" : "Room note"} onChange={(event) => setEditing({ ...editing, body: event.target.value })} />
                    {editing.kind === "link" ? <input className="v-hc-prompt-input" type="url" maxLength={500} value={editing.url} disabled={hc.busy} placeholder="https://" onChange={(event) => setEditing({ ...editing, url: event.target.value })} /> : null}
                    <span className="v-hc-row-actions">
                      <button type="submit" className="v-hc-btn compact" disabled={hc.busy}>Save</button>
                      <button type="button" className="v-hc-btn compact" disabled={hc.busy} onClick={() => setEditing(null)}>Cancel</button>
                    </span>
                  </form>
                ) : (
                  <>
                    <span className="v-hc-drop-title">{dropTitle(drop)}{drop.editedAt ? <em className="v-hc-edited-mark"> (edited)</em> : null}</span>
                    {drop.kind === "link" && drop.url && (
                      <a className="v-hc-drop-url" href={drop.url} target="_blank" rel="noreferrer">{drop.url}</a>
                    )}
                  </>
                )}
              </span>
              {(drop.isOwn || canManage) && editing?.id !== drop.id && (
                <span className="v-hc-row-actions">
                  {drop.isOwn ? <button type="button" className="v-hc-icon-btn" disabled={hc.busy} aria-label="Edit your drop" title="Edit your drop" onClick={() => setEditing({ id: drop.id, kind: drop.kind, body: drop.body || "", url: drop.url || "" })}>
                    <Pencil size={13} aria-hidden="true" />
                  </button> : null}
                  {drop.isOwn ? (confirmRemoveId === drop.id ? (
                    <>
                      <button type="button" className="v-hc-btn compact" disabled={hc.busy} onClick={() => setConfirmRemoveId(null)}>Keep</button>
                      <button type="button" className="v-hc-btn compact danger" disabled={hc.busy} onClick={() => hc.deleteDrop(drop.id).then(() => setConfirmRemoveId(null)).catch(() => {})}>Remove</button>
                    </>
                  ) : (
                    <button type="button" className="v-hc-icon-btn" disabled={hc.busy} aria-label="Remove your drop" title="Remove your drop" onClick={() => setConfirmRemoveId(drop.id)}>
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  )) : null}
                  {canManage ? <button
                    type="button"
                    className="v-hc-icon-btn"
                    disabled={hc.busy}
                    aria-label="Pin drop"
                    title="Pin drop"
                    onClick={() => hc.pinTarget({ targetType: "hearth_drop", targetId: drop.id }).catch(() => {})}
                  >
                    <Pin size={14} aria-hidden="true" />
                  </button> : null}
                  {canManage ? <button
                    type="button"
                    className="v-hc-icon-btn"
                    disabled={hc.busy}
                    aria-label="Hide drop"
                    title="Hide drop"
                    onClick={() => hc.hideDrop(drop.id).catch(() => {})}
                  >
                    <EyeOff size={14} aria-hidden="true" />
                  </button> : null}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="v-hc-placeholder-body" data-role="drops-empty">No drops yet. A single note is enough to warm the room.</div>
      )}
    </section>
  );
}

function HostSteward({ hc, setupChecklist, recipeLabel, onInvite }) {
  const steward = hc.data?.hostSteward || null;
  if (!steward?.available) return null;
  const health = steward.health || {};
  const support = supportItems(steward.supportState);
  const setup = hc.data?.setup || {};
  return (
    <section className="v-hc-card v-hc-host-steward" data-role="host-steward">
      <div className="v-hc-section-head">
        <span className="v-hc-kicker"><ShieldCheck size={13} aria-hidden="true" /> Host Steward</span>
      </div>
      <div className="v-hc-health-grid">
        <span data-on={health.livePrompt ? "true" : "false"}><Check size={13} aria-hidden="true" /> Prompt</span>
        <span data-on={health.moodSet ? "true" : "false"}><Check size={13} aria-hidden="true" /> Mood</span>
        <span data-on={health.pinnedDropPresent ? "true" : "false"}><Pin size={13} aria-hidden="true" /> Pin</span>
        <span>{Number(health.softDropCount || 0)} drops</span>
        <span>{Number(health.traceCount || 0)} traces</span>
        <span>{Number(health.moderationQueueSize || 0)} reports</span>
      </div>
      {setupChecklist.length > 0 && (
        <ul className="v-hc-steward-setup" aria-label={`Set up your ${recipeLabel}`}>
          {setupChecklist.map((task) => {
            const complete =
              (task.key === "write-first-prompt" && setup.firstPromptComplete) ||
              (task.key === "set-room-mood" && setup.moodSetComplete) ||
              (task.key === "invite-first-members" && setup.inviteFirstMembersComplete) ||
              (task.key === "leave-first-trace" && setup.roomActivatedComplete) ||
              (task.key === "drop-first-thought" && setup.firstDropComplete) ||
              (task.key === "pin-first-drop" && setup.pinFocusComplete);
            return (
              <li key={task.key} data-complete={complete ? "true" : "false"}>
                <span className="v-hc-mini-check" aria-hidden="true">{complete ? "✓" : ""}</span>
                <span>{task.label}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="v-hc-support-grid" data-role="support-state">
        {support.map((item, i) => (
          <span key={`${item.label}-${i}`} className="v-hc-support-chip" data-state={item.state || "unknown"}>
            <ShieldCheck size={13} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
      <button type="button" className="v-hc-btn primary" onClick={onInvite}>
        <UserPlus size={14} aria-hidden="true" /> Invite people
      </button>
    </section>
  );
}

// ─── Live ritual countdown (Phase 5) ────────────────────────────────────────
// Ticks client-side from the live prompt's closes_at — never from manifest
// config. Honest "no ritual open" state when nothing is live.
function RitualCountdown({ closesAt, opensAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!closesAt) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [closesAt]);

  if (!closesAt) {
    return <span className="v-hc-countdown" data-state="closed"><Clock size={13} aria-hidden="true" /> No ritual open</span>;
  }
  const remaining = new Date(closesAt).getTime() - now;
  if (remaining <= 0) {
    return <span className="v-hc-countdown" data-state="closed"><Clock size={13} aria-hidden="true" /> Closed</span>;
  }
  const totalSec = Math.floor(remaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const label = days >= 1
    ? `closes in ${days}d ${hrs}h`
    : hrs >= 1
      ? `closes in ${hrs}h ${String(mins).padStart(2, "0")}m`
      : `closes in ${mins}:${String(secs).padStart(2, "0")}`;
  return (
    <span className="v-hc-countdown" data-state="live" title={`opened ${opensAt ? new Date(opensAt).toLocaleString() : ""}`}>
      <Clock size={13} aria-hidden="true" /> {label}
    </span>
  );
}

// ─── This Week schedule strip (Phase 5) ──────────────────────────────────────
function ThisWeekStrip({ entries, timezone }) {
  const list = Array.isArray(entries) ? entries.filter((e) => e.status !== "none") : [];
  if (list.length === 0) {
    return (
      <section className="v-hc-section v-hc-this-week" data-role="this-week" data-state="empty">
        <div className="v-hc-section-head">
          <span className="v-hc-section-title">This week</span>
          <span className="v-hc-phase-tag" data-live="true">Cadence</span>
        </div>
        <div className="v-hc-placeholder-body">No rituals scheduled this week yet.</div>
      </section>
    );
  }
  return (
    <section className="v-hc-section v-hc-this-week" data-role="this-week">
      <div className="v-hc-section-head">
        <span className="v-hc-section-title"><CalendarDays size={14} aria-hidden="true" /> This week</span>
        <span className="v-hc-phase-tag" data-live="true">{timezone || "UTC"}</span>
      </div>
      <ol className="v-hc-week-row">
        {list.map((e) => (
          <li className="v-hc-week-day" key={e.date} data-status={e.status} title={e.label || ""}>
            <span className="v-hc-week-dot" aria-hidden="true" />
            <span className="v-hc-week-name">{WEEKDAY_LABELS[e.weekday] || "—"}</span>
            <span className="v-hc-week-status">{e.status}</span>
            {e.responseCount != null && e.responseCount > 0 && (
              <span className="v-hc-week-count">{e.responseCount}</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

// ─── Owner cadence create form (Phase 5) ─────────────────────────────────────
function CadenceCreateForm({ oh, suggestedRituals, cadenceTemplates }) {
  const defaultTemplate = cadenceTemplates[0] || { recurrence: "daily", openTime: "18:00", durationHours: 4, days: [] };
  const [template, setTemplate] = useState(defaultTemplate);
  const [text, setText] = useState(suggestedRituals[0]?.text || "Three words for today.");
  const [shape, setShape] = useState(suggestedRituals[0]?.shape || "word");
  const [openTime, setOpenTime] = useState(defaultTemplate.openTime || "18:00");
  const trimmed = text.trim();
  const submit = () => {
    if (!trimmed || oh.busy) return;
    oh.createCadence({
      recurrence: template.recurrence || "daily",
      daysOfWeek: Array.isArray(template.days) ? template.days : [],
      openTime,
      durationHours: template.durationHours || 4,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      promptTemplate: { text: trimmed, shape },
    }).catch(() => {});
  };
  return (
    <div className="v-hc-cadence-form" data-role="cadence-create">
      {suggestedRituals.length > 0 && (
        <div className="v-hc-suggested-list" data-role="suggested-rituals">
          {suggestedRituals.map((r, i) => (
            <button
              key={`${r.text}-${i}`}
              type="button"
              className="v-hc-suggested-chip"
              disabled={oh.busy}
              onClick={() => { setText(r.text); setShape(r.shape || "word"); }}
            >
              {r.text}
            </button>
          ))}
        </div>
      )}
      {cadenceTemplates.length > 0 && (
        <div className="v-hc-suggested-list" data-role="cadence-templates">
          {cadenceTemplates.map((tpl, i) => {
            const active = tpl === template || (tpl.recurrence === template.recurrence && tpl.openTime === template.openTime);
            return (
              <button
                key={`${tpl.recurrence}-${tpl.openTime}-${i}`}
                type="button"
                className="v-hc-suggested-chip"
                data-active={active ? "true" : "false"}
                disabled={oh.busy}
                onClick={() => {
                  setTemplate(tpl);
                  setOpenTime(tpl.openTime || "18:00");
                }}
              >
                {tpl.recurrence === "weekly" ? "Weekly" : "Daily"} · {formatClock(tpl.openTime)}
              </button>
            );
          })}
        </div>
      )}
      <form
        className="v-hc-cadence-form-row"
        onSubmit={(e) => { e.preventDefault(); submit(); }}
      >
        <label className="v-hc-visually-hidden" htmlFor="v-hc-ritual-text">The ritual prompt</label>
        <input
          id="v-hc-ritual-text"
          className="v-hc-prompt-input"
          type="text"
          maxLength={400}
          placeholder="three words for today…"
          value={text}
          disabled={oh.busy}
          onChange={(e) => setText(e.target.value)}
        />
        <label className="v-hc-visually-hidden" htmlFor="v-hc-ritual-time">Open time</label>
        <input
          id="v-hc-ritual-time"
          className="v-hc-prompt-input v-hc-time-input"
          type="time"
          value={openTime}
          disabled={oh.busy}
          onChange={(e) => setOpenTime(e.target.value)}
        />
        <button type="submit" className="v-hc-btn primary" disabled={oh.busy || !trimmed}>Open the room</button>
      </form>
      <div className="v-hc-cadence-hint">A daily ritual opens at {formatClock(openTime)} and a live one starts now.</div>
    </div>
  );
}

// ─── Owner cadence controls (Phase 5) ────────────────────────────────────────
function OwnerCadenceControls({ oh, cadence }) {
  const paused = cadence?.status === "paused";
  return (
    <section className="v-hc-section v-hc-cadence-controls" data-role="cadence-controls">
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Host · cadence</span>
        <span className="v-hc-phase-tag" data-live="true">{cadenceSummary(cadence)}</span>
      </div>
      <div className="v-hc-cadence-meta">
        {paused
          ? "Paused — no new rituals will open."
          : cadence?.nextRunAt
            ? `Next ritual ${new Date(cadence.nextRunAt).toLocaleString()}`
            : "No next ritual scheduled."}
      </div>
      <div className="v-hc-actions">
        <button type="button" className="v-hc-btn" disabled={oh.busy} onClick={() => oh.forceOpen(cadence.id).catch(() => {})}>
          <Play size={14} aria-hidden="true" /> Start now
        </button>
        {paused ? (
          <button type="button" className="v-hc-btn" disabled={oh.busy} onClick={() => oh.resumeCadence(cadence.id).catch(() => {})}>
            <Play size={14} aria-hidden="true" /> Resume
          </button>
        ) : (
          <button type="button" className="v-hc-btn" disabled={oh.busy} onClick={() => oh.pauseCadence(cadence.id).catch(() => {})}>
            <Pause size={14} aria-hidden="true" /> Pause
          </button>
        )}
        <button type="button" className="v-hc-btn" disabled={oh.busy || paused} onClick={() => oh.skipCadence(cadence.id).catch(() => {})}>
          <SkipForward size={14} aria-hidden="true" /> Skip next
        </button>
      </div>
    </section>
  );
}

function OpenHoursFeaturedResponse({ featured, canManage, oh }) {
  return (
    <section className="v-hc-card v-hc-oh-featured" data-role="featured-response" data-state={featured ? "live" : "empty"}>
      <div className="v-hc-section-head">
        <span className="v-hc-kicker"><Sparkles size={14} aria-hidden="true" /> Featured response</span>
      </div>
      {featured ? (
        <>
          {featured.promptText && <div className="v-hc-pin-context">{featured.promptText}</div>}
          <div className="v-hc-featured-copy">{featured.text || "Featured ritual response"}</div>
          <div className="v-hc-cadence-meta">
            {featured.featuredAt ? `Featured ${formatShortDate(featured.featuredAt)}` : "Host featured"}
          </div>
          {canManage && (
            <button type="button" className="v-hc-btn" disabled={oh.busy} onClick={() => oh.clearFeaturedResponse(featured.id).catch(() => {})}>
              <PinOff size={14} aria-hidden="true" /> Clear feature
            </button>
          )}
        </>
      ) : (
        <div className="v-hc-placeholder-body">
          {canManage ? "Use the sparkle button beside a ritual answer to feature it." : "The host has not featured a response yet."}
        </div>
      )}
    </section>
  );
}

function OpenHoursStreakPanel({ streak }) {
  const state = streak?.state || "quiet";
  return (
    <section className="v-hc-section v-hc-oh-streak" data-role="streak-state" data-state={state}>
      <div className="v-hc-section-head">
        <span className="v-hc-section-title"><Trophy size={14} aria-hidden="true" /> Rhythm</span>
        <span className="v-hc-phase-tag" data-live="true">{streak?.recurrenceKind || "ritual"}</span>
      </div>
      <div className="v-hc-streak-number">
        <span>{Number(streak?.currentStreak || 0)}</span>
        <small>current</small>
      </div>
      <div className="v-hc-placeholder-body">{streak?.label || "No ritual responses yet."}</div>
      {streak?.longestStreak > 0 && (
        <div className="v-hc-cadence-meta">Best run: {streak.longestStreak}. Last joined {formatShortDate(streak.lastParticipatedAt) || "recently"}.</div>
      )}
    </section>
  );
}

function OpenHoursBroadcastSample({ sampling }) {
  if (!sampling || sampling.mode !== "broadcast") return null;
  return (
    <section className="v-hc-section v-hc-oh-broadcast" data-role="broadcast-sampling" data-sampled={sampling.sampled ? "true" : "false"}>
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Broadcast responses</span>
        <span className="v-hc-phase-tag" data-live="true">{sampling.displayedCount}/{sampling.totalCount}</span>
      </div>
      {sampling.responses?.length > 0 ? (
        <ul className="v-hc-response-stream">
          {sampling.responses.map((r) => (
            <li className="v-hc-response-row" key={r.id}>
              <span className="v-hc-response-value">{r.text || responseText(r.value)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="v-hc-placeholder-body">No sampled responses yet.</div>
      )}
    </section>
  );
}

function OpenHoursArchive({ archive }) {
  const items = Array.isArray(archive?.items) ? archive.items : [];
  return (
    <section className="v-hc-section v-hc-oh-archive" data-role="archive" data-state={items.length ? "live" : "empty"}>
      <div className="v-hc-section-head">
        <span className="v-hc-section-title"><Archive size={14} aria-hidden="true" /> Archive</span>
        <span className="v-hc-phase-tag" data-live="true">{items.length}</span>
      </div>
      {items.length > 0 ? (
        <ol className="v-hc-archive-list">
          {items.slice(0, 5).map((item) => (
            <li className="v-hc-archive-item" key={item.promptId}>
              <div className="v-hc-archive-title">{item.ritualText}</div>
              <div className="v-hc-cadence-meta">
                {formatShortDate(item.closedAt || item.openedAt)} · {item.responseCount} {item.responseCount === 1 ? "response" : "responses"} · {item.responderCount} {item.responderCount === 1 ? "member" : "members"}
              </div>
              {item.featuredResponse && (
                <div className="v-hc-archive-featured">
                  <Sparkles size={13} aria-hidden="true" /> {item.featuredResponse.text}
                </div>
              )}
              {item.responseSample?.responses?.length > 0 && (
                <div className="v-hc-archive-sample">
                  {item.responseSample.responses.slice(0, 3).map((r) => (
                    <span key={r.id}>{r.text || responseText(r.value)}</span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div className="v-hc-placeholder-body">Closed rituals will appear here as the room’s memory.</div>
      )}
    </section>
  );
}

function OpenHoursSupportState({ supportState }) {
  const items = openHoursSupportItems(supportState);
  if (items.length === 0) return null;
  return (
    <section className="v-hc-block" data-role="support-state">
      <div className="v-hc-section-head">
        <span className="v-hc-kicker"><ShieldCheck size={14} aria-hidden="true" /> Support state</span>
      </div>
      <div className="v-hc-support-grid">
        {items.map((item, i) => (
          <span key={`${item.label}-${i}`} className="v-hc-support-chip" data-state={item.state || item.deployed || "unknown"}>
            <ShieldCheck size={13} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
    </section>
  );
}

// ─── Open Hours Today surface (Phase 5) ──────────────────────────────────────
// The live ritual IS the live Prompt; its response composer + stream are
// rendered by the Prompt Engine (PromptCard / usePromptEngine), with the
// cadence layer adding the countdown chip, the This-Week strip, and the owner
// scheduling controls. Nothing here is rendered from manifest config.
function OpenHoursToday({ oh, pe, canManage, suggestedRituals, cadenceTemplates, sidePresence, inviteSection, setupSection }) {
  const cadence = oh.data?.cadence || null;
  const ritual = oh.data?.liveRitual || null;
  const featured = oh.data?.featuredResponse || null;
  const streak = oh.data?.streak || null;
  const archive = oh.data?.archive || null;
  const sampling = oh.data?.responseSampling || null;
  const closesAt = ritual?.closesAt || null;
  const hasLiveRitual = !!ritual;
  const noCadence = !cadence || cadence.status === "archived";

  return (
    <div className="v-hc-room-layout" data-role="open-hours-layout">
      <main className="v-hc-room-main">
        <section className="v-hc-stage v-hc-ritual-stage" data-role="ritual" data-live={hasLiveRitual ? "true" : "false"}>
          <div className="v-hc-section-head">
            <span className="v-hc-kicker" data-live="true">Today’s ritual</span>
            <RitualCountdown closesAt={closesAt} opensAt={ritual?.opensAt} />
          </div>

          {hasLiveRitual ? (
            <PromptCard
              pe={pe}
              canManage={false}
              canPin={canManage}
              pinLabel="Feature answer"
              onPinResponse={(response) => oh.featureResponse(response.id)}
            />
          ) : oh.loading ? (
            <div className="v-hc-prompt-card" data-state="loading" aria-busy="true">
              <div className="v-hc-skeleton v-hc-skeleton-line" style={{ width: "66%" }} />
              <div className="v-hc-skeleton v-hc-skeleton-line" style={{ width: "38%" }} />
            </div>
          ) : (
            <div className="v-hc-prompt-card" data-state="empty">
              <div className="v-hc-prompt-empty-title">No ritual is open right now</div>
              <div className="v-hc-placeholder-body">
                {noCadence
                  ? (canManage ? "Set a cadence below and the room gets a standing ritual with a countdown." : "The host hasn’t set the room’s hours yet.")
                  : cadence?.nextRunAt
                    ? `The next ritual opens ${new Date(cadence.nextRunAt).toLocaleString()}.`
                    : "The room is between rituals."}
              </div>
              {canManage && cadence && !noCadence && (
                <button type="button" className="v-hc-btn primary" disabled={oh.busy} onClick={() => oh.forceOpen(cadence.id).catch(() => {})}>
                  <Play size={14} aria-hidden="true" /> Start one now
                </button>
              )}
            </div>
          )}
        </section>

        <OpenHoursFeaturedResponse featured={featured} canManage={canManage} oh={oh} />
        <OpenHoursBroadcastSample sampling={sampling} />

        {canManage && noCadence && (
          <section className="v-hc-card v-hc-cadence-controls" data-role="cadence-controls" data-state="empty">
            <div className="v-hc-section-head">
              <span className="v-hc-kicker">Open the room on a schedule</span>
            </div>
            <CadenceCreateForm oh={oh} suggestedRituals={suggestedRituals} cadenceTemplates={cadenceTemplates} />
          </section>
        )}
        {canManage && cadence && !noCadence && <OwnerCadenceControls oh={oh} cadence={cadence} />}
      </main>

      <aside className="v-hc-room-side">
        {sidePresence}
        <ThisWeekStrip entries={oh.data?.thisWeek} timezone={oh.data?.timezone} />
        {/* HC-R2 — host-curated Open Hours materials (recipe-wide + active
            cadence), placed in the side column near Today's ritual. */}
        <OpenHoursResourceMaterials cadence={cadence} />
        <OpenHoursStreakPanel streak={streak} />
        <OpenHoursArchive archive={archive} />
        <OpenHoursSupportState supportState={oh.data?.supportState} />
        {inviteSection}
        {setupSection}
      </aside>
    </div>
  );
}

// ─── Integrated recipe topbar (design-spec MockTop) ─────────────────────────
// Replaces the generic grey identity banner: accent versemark + Cormorant room
// name + `hybrid_club · recipe` mono label + presence count + Invite. Part of
// the full-bleed recipe surface, never a separate hero.
function RecipeTopbar({ roomName, recipeKey, isOpenHours, memberCount, streak, onInvite }) {
  const here = memberCount != null ? memberCount : null;
  const keptStreak = isOpenHours && streak && Number(streak.currentStreak) > 0 ? Number(streak.currentStreak) : null;
  return (
    <header className="v-hc-topbar" data-role="recipe-topbar">
      <span className="v-hc-mark" aria-hidden="true">{initialOf(roomName)}</span>
      <div className="v-hc-topbar-id">
        <span className="v-hc-room-name">{roomName}</span>
        <span className="v-hc-topbar-mono">hybrid_club · {recipeKey}</span>
      </div>
      <div className="v-hc-topbar-actions">
        {keptStreak != null && (
          <span className="v-hc-streak-pill" title="Your participation streak">
            <Trophy size={13} aria-hidden="true" /> day {keptStreak} · kept
          </span>
        )}
        {here != null && (
          <span className="v-hc-here">{here} {here === 1 ? "here" : "here"}</span>
        )}
        <button type="button" className="v-hc-btn primary v-hc-topbar-invite" onClick={onInvite}>
          <UserPlus size={14} aria-hidden="true" /> Invite
        </button>
      </div>
    </header>
  );
}

export default function HybridClubLoungeBlock({ ui = {}, data = {} }) {
  const { emitIntent, verseName, currentUserRole, userSubAccount, verseId, memberCount } = useVerse();

  const recipeKey = data.recipeKey || "hearth";
  const isOpenHours = data.isOpenHours === true || recipeKey === "open_hours";
  const recipeLabel = ui.recipeLabel || (isOpenHours ? "Open Hours" : "Hearth");
  const surfaceLabel = ui.surfaceLabel || (isOpenHours ? "Today" : "The Hearth");
  // The room's display name comes from the compiled identity (`ui.title` =
  // builder_config.name). `verseName` from context is the route SLUG, so it is
  // only a last-resort fallback — never the primary label.
  const roomName = ui.title || ui.subtitle || verseName || "This room";

  const role = String(currentUserRole || "member").toLowerCase();
  const selfProfile = userSubAccount?.profiledata || {};
  const selfName = String(selfProfile.displayName || selfProfile.name || "You").trim() || "You";

  const setupChecklist = Array.isArray(data.setupChecklist) ? data.setupChecklist : [];
  const suggestedPrompts = Array.isArray(data.suggestedPrompts) ? data.suggestedPrompts : [];
  const suggestedMoods = Array.isArray(data.suggestedMoods) ? data.suggestedMoods : [];
  const suggestedDrops = Array.isArray(data.suggestedDrops) ? data.suggestedDrops : [];
  const fallbackMoodLabel = data.ambientSeedLabel || null;

  const suggestedRituals = Array.isArray(data.suggestedRituals) ? data.suggestedRituals : [];
  const cadenceTemplates = Array.isArray(data.cadenceTemplates) ? data.cadenceTemplates : [];

  const pe = usePromptEngine(verseId);
  // Hearth Core (mood/traces/drops) only matters for Hearth; Open Hours Cadence
  // (rituals/countdown/This Week) only for Open Hours — each fetches only its
  // own recipe's live state.
  const hc = useHearthCore(verseId);
  const oh = useOpenHoursCadence(verseId, { enabled: isOpenHours });

  const canManage = isOpenHours
    ? (oh.data?.viewer?.canManageCadence ?? pe.data?.viewer?.canManage ?? (role === "owner" || role === "mod"))
    : (hc.data?.viewer?.canManage ?? pe.data?.viewer?.canManage ?? (role === "owner" || role === "mod"));
  const setupState = hc.data?.setup || {};
  const firstPromptComplete = !!pe.data?.setup?.firstPromptComplete || !!setupState.firstPromptComplete;
  // The set-room-mood task completes ONLY from a real live ambient row (never
  // the manifest seed / a variant default with no row / CSS-token existence).
  const moodSetComplete = !!hc.data?.setup?.moodSetComplete;
  // Open Hours setup completion comes from live cadence/ritual rows.
  const cadenceSetComplete = !!oh.data?.setup?.cadenceSetComplete;
  const firstRitualComplete = !!oh.data?.setup?.firstRitualComplete;
  const inviteFirstOpenHourComplete = !!oh.data?.setup?.inviteFirstOpenHourComplete;
  const archiveStartedComplete = !!oh.data?.setup?.archiveStartedComplete;
  const streakStartedComplete = !!oh.data?.setup?.streakStartedComplete;
  const featuredResponseComplete = !!oh.data?.setup?.featuredResponseComplete;

  // Bounded ambient → token overrides resolved server-side. Applied as CSS
  // custom properties on the lounge container; the CSS reads var(--hc-ambient-*)
  // so a mood re-tints the whole room with NO raw literals in components.
  const ambientTokens = (hc.data?.ambient?.tokens && !isOpenHours) ? hc.data.ambient.tokens : {};

  const openInvite = () =>
    emitIntent({ type: "OPEN_INVITE_SHEET", from: "HybridClubLoungeBlock", payload: { recipe: recipeKey } });

  const pinResponse = (response) =>
    hc.pinTarget({ targetType: "prompt_response", targetId: response.id });

  const pinTrace = (trace) =>
    hc.pinTarget({ targetType: "presence_trace", targetId: trace.id });

  // Hearth's always-on prompt section (Open Hours renders its ritual via
  // OpenHoursToday instead).
  const hasLivePrompt = !!pe.data?.livePrompt;
  const promptSection = (
    <section className="v-hc-stage" data-role="prompt">
      <div className="v-hc-section-head">
        <span className="v-hc-kicker" data-live="true">The room is asking</span>
      </div>
      <PromptCard pe={pe} canManage={canManage} canPin={canManage} onPinResponse={pinResponse} />
      {!hasLivePrompt && canManage && !pe.loading && (
        <OwnerStarter pe={pe} suggestedPrompts={suggestedPrompts} />
      )}
    </section>
  );

  const setupSection = setupChecklist.length > 0 ? (
    <section className="v-hc-section" data-role="setup-checklist">
      <div className="v-hc-section-head">
        <span className="v-hc-section-title">Set up your {recipeLabel}</span>
        <span className="v-hc-phase-tag">Setup</span>
      </div>
      <ul className="v-hc-setup-list">
        {setupChecklist.map((task) => {
          const complete =
            (task.key === "write-first-prompt" && firstPromptComplete) ||
            (task.key === "set-room-mood" && moodSetComplete) ||
            (task.key === "invite-first-members" && setupState.inviteFirstMembersComplete) ||
            (task.key === "leave-first-trace" && setupState.roomActivatedComplete) ||
            (task.key === "drop-first-thought" && setupState.firstDropComplete) ||
            (task.key === "pin-first-drop" && setupState.pinFocusComplete) ||
            // Open Hours (Phase 5) — completes from live cadence/ritual rows.
            (task.key === "pick-ritual-cadence" && cadenceSetComplete) ||
            (task.key === "confirm-first-ritual" && firstRitualComplete) ||
            (task.key === "invite-first-open-hour" && inviteFirstOpenHourComplete) ||
            (task.key === "archive-first-ritual" && archiveStartedComplete) ||
            (task.key === "start-ritual-rhythm" && streakStartedComplete) ||
            (task.key === "feature-first-response" && featuredResponseComplete);
          return (
            <li className="v-hc-setup-item" key={task.key} data-task={task.key} data-complete={complete ? "true" : "false"}>
              <span className="v-hc-setup-box" data-complete={complete ? "true" : "false"} aria-hidden="true">
                {complete ? "✓" : ""}
              </span>
              <span className="v-hc-setup-text">
                <span className="v-hc-setup-label">{task.label}</span>
                {task.hint && <span className="v-hc-setup-hint">{task.hint}</span>}
              </span>
              {!complete && task.phase && <span className="v-hc-phase-tag">{task.phase}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  ) : null;

  const inviteSection = (
    <section className="v-hc-section" data-role="lounge-body" data-state="empty">
      <div className="v-hc-placeholder-body">
        {`${roomName} is open. Invite a few people and the room will start to feel inhabited.`}
      </div>
      <div className="v-hc-actions" style={{ marginTop: 12 }}>
        <button type="button" className="v-hc-btn primary" data-role="invite-button" onClick={openInvite}>
          <UserPlus size={14} aria-hidden="true" /> Invite people
        </button>
      </div>
    </section>
  );

  const openHoursSelfPresence = (
    <section className="v-hc-block" data-role="presence">
      <div className="v-hc-section-head">
        <span className="v-hc-kicker">Around now</span>
      </div>
      <div className="v-hc-presence">
        <span className="v-hc-presence-chip" data-role="self-presence">
          <span className="v-hc-avatar" aria-hidden="true">{initialOf(selfName)}</span>
          <span>{selfName}</span>
          {(role === "owner" || role === "mod") && (
            <span className="v-hc-presence-role">{role}</span>
          )}
        </span>
      </div>
    </section>
  );

  return (
    <div className="v-hc-lounge" data-recipe={recipeKey} data-surface-label={surfaceLabel} style={ambientTokens}>
      {/* Integrated recipe topbar (design-spec MockTop) — replaces the grey
          identity banner. Owns the room's identity inline on the full surface. */}
      <RecipeTopbar
        roomName={roomName}
        recipeKey={recipeKey}
        isOpenHours={isOpenHours}
        memberCount={memberCount}
        streak={oh.data?.streak}
        onInvite={openInvite}
      />

      {/* Ambient mood — Hearth renders the LIVE mood + tints tokens; Open Hours
          keeps an honest theme placeholder (Theme UI is a later phase). */}
      <MoodBand
        hc={hc}
        isOpenHours={isOpenHours}
        fallbackLabel={fallbackMoodLabel}
        suggestedMoods={suggestedMoods}
        canManage={canManage}
      />

      {isOpenHours ? (
        <OpenHoursToday
          oh={oh}
          pe={pe}
          canManage={canManage}
          suggestedRituals={suggestedRituals}
          cadenceTemplates={cadenceTemplates}
          sidePresence={openHoursSelfPresence}
          inviteSection={inviteSection}
          setupSection={setupSection}
        />
      ) : (
        <div className="v-hc-room-layout" data-role="hearth-ga-layout">
          <main className="v-hc-room-main">
            <PinnedDrop hc={hc} canManage={canManage} />
            {promptSection}
            <SoftComposer hc={hc} suggestedDrops={suggestedDrops} />
            <DropList hc={hc} canManage={canManage} />
          </main>
          <aside className="v-hc-room-side">
            {/* Presence + traces (live) live in the side column, matching the
                design-spec "Around now" rail. */}
            <PresenceTraces hc={hc} selfName={selfName} role={role} canManage={canManage} onPinTrace={pinTrace} />
            <HostSteward hc={hc} setupChecklist={setupChecklist} recipeLabel={recipeLabel} onInvite={openInvite} />
            {/* HC-R2 — compact host-curated Hearth room materials, near Host
                Steward; kept soft so it never competes with drops/pins. */}
            <HearthRoomMaterials />
            {inviteSection}
            {setupSection}
          </aside>
        </div>
      )}
    </div>
  );
}
