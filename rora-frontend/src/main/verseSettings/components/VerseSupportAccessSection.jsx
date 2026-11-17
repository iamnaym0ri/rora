import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { extractApiErrorMessage } from "./SettingsToastErrors.jsx";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";
import ErrorToast from "../../../platform/ErrorToast.jsx";

// PHASE 4, §51 — THE OWNER'S SIDE OF THE DRAWBRIDGE.
//
// "Avoid overwhelming normal Verse settings. The owner should understand what
// access is being granted. Use plain language."
//
// So this section is SILENT by default. An owner with no pending request and no
// live grant sees one calm line telling them nobody has access — which is the
// state almost every owner is in almost all of the time, and it should not look
// like a control panel demanding attention.
//
// It becomes a decision surface only when there is a decision: a request
// arrives, or a grant is live and could be revoked.
//
// ─── THE WORDING IS THE SERVER'S ────────────────────────────────────────────
//
// Every capability label and detail comes from `capabilityCatalog` in the
// response, not from a string in this file. An owner approving "Read your
// Verse's configuration" must be approving exactly the capability that sentence
// describes, and the only way to guarantee that is for the sentence and the
// permission to have one source.
//
// Release 2.2.19 (owner item 19): support access exists only for a Verse you own, and only a self-made Verse has an
// owner, so someone who owns none is told so here (the section used to render nothing at all). The picker and
// checkboxes are Rora's, the body has its side padding, and a failed "Take access back" says it failed.

function formatWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function remaining(expiresAt) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "expired";
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 24) return `${Math.floor(hours / 24)} day${hours >= 48 ? "s" : ""} left`;
  if (hours >= 1) return `${hours} hour${hours > 1 ? "s" : ""} left`;
  return `${Math.max(1, Math.round(ms / 60_000))} minutes left`;
}

function useVerseSupport(verseId) {
  const [state, setState] = useState({ loading: true, error: "", data: null });

  const load = useCallback(async () => {
    if (!verseId) return;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const { data } = await axios.get(`/verses/${verseId}/support`);
      setState({ loading: false, error: "", data });
    } catch (error) {
      setState({
        loading: false,
        error: error?.response?.data?.message || "Support access could not be loaded.",
        data: null,
      });
    }
  }, [verseId]);

  useEffect(() => { void load(); }, [load]);
  return { ...state, reload: load };
}

function RequestDecision({ verseId, request, catalog, presets, onDone }) {
  // An owner may grant a SUBSET of what was asked for. Pre-selected to what was
  // requested, because that is the common answer, but every box is theirs.
  const [granted, setGranted] = useState(() => request.capabilities.map((c) => c.capabilityId));
  const [duration, setDuration] = useState(presets?.[1]?.seconds ?? 14400);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const byId = useMemo(
    () => new Map((catalog || []).map((entry) => [entry.capabilityId, entry])),
    [catalog],
  );

  async function decide(approve) {
    setBusy(true); setError("");
    try {
      if (approve) {
        // No `delegateAccountId`: the server derives the recipient from the
        // request itself, so a tampered body cannot redirect this grant to a
        // different operator than the one the owner is looking at.
        await axios.post(`/verses/${verseId}/support/grants`, {
          requestId: request.requestId,
          capabilities: granted,
          purpose: request.purpose,
          durationSeconds: duration,
        });
      } else {
        await axios.post(`/verses/${verseId}/support/deny`, { requestId: request.requestId });
      }
      await onDone();
    } catch (err) {
      setError(err?.response?.data?.message || "That did not go through. Try again.");
    } finally { setBusy(false); }
  }

  return (
    <div className="verse-support-request">
      <p className="verse-support-request__lead">
        Someone at Rora is asking to look at part of your Verse.
      </p>
      <blockquote className="verse-support-request__purpose">“{request.purpose}”</blockquote>

      <p className="verse-support-label">They want to:</p>
      <ul className="verse-support-caps">
        {request.capabilities.map((capability) => {
          const entry = byId.get(capability.capabilityId) || capability;
          const checked = granted.includes(capability.capabilityId);
          return (
            <li key={capability.capabilityId}>
              <label>
                <input
                  type="checkbox"
                  className="main-verse-settings-check"
                  checked={checked}
                  onChange={() => setGranted((prev) => (
                    checked ? prev.filter((id) => id !== capability.capabilityId) : [...prev, capability.capabilityId]
                  ))}
                />
                <span>
                  <strong>{entry.label}</strong>
                  <small>{entry.detail}</small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <label className="verse-support-label" htmlFor={`support-duration-${request.requestId}`}>For how long?</label>
      <select
        id={`support-duration-${request.requestId}`}
        className="main-verse-settings-select"
        value={duration}
        onChange={(event) => setDuration(Number(event.target.value))}
      >
        {(presets || []).map((preset) => (
          <option key={preset.seconds} value={preset.seconds}>
            {preset.label}{preset.exceptional ? " — longer than usual" : ""}
          </option>
        ))}
      </select>

      <ErrorToast message={error} id="verse-support-decision-error" />
      <div className="verse-support-actions">
        <button type="button" className="verse-support-btn verse-support-btn--primary"
          disabled={busy || granted.length === 0} onClick={() => decide(true)}>
          {busy ? "Working…" : "Allow"}
        </button>
        <button type="button" className="verse-support-btn" disabled={busy} onClick={() => decide(false)}>
          Not now
        </button>
      </div>
      <p className="verse-support-note">
        You can take this back at any time, and it ends on its own when the time is up.
      </p>
    </div>
  );
}

const NO_SUPPORT_VERSES_COPY = "You don't own a Verse yet. Support access is for Verses you create; predefined Verses, like Aesthetic, have no owner and nothing to grant.";

export default function VerseSupportAccessSection({ sectionKey, title, innerRef, loadState, onRetry, ownedRows = [] }) {
  const [selectedVerseId, setSelectedVerseId] = useState(() => ownedRows[0]?.verseId ?? null);
  useEffect(() => {
    // A Verse archived meanwhile is no longer yours to grant on; fall back to the first one that is.
    if (ownedRows.some((row) => row.verseId === selectedVerseId)) return;
    setSelectedVerseId(ownedRows[0]?.verseId ?? null);
  }, [ownedRows, selectedVerseId]);

  const { loading, error, data, reload } = useVerseSupport(selectedVerseId);
  const [revoking, setRevoking] = useState(null);
  const [revokeError, setRevokeError] = useState(null);

  const liveGrants = (data?.grants || []).filter((grant) => grant.state === "active");
  const pending = data?.pendingRequests || [];
  const history = data?.accessHistory || [];

  async function revoke(grantId) {
    setRevoking(grantId);
    setRevokeError(null);
    try {
      await axios.delete(`/verses/${selectedVerseId}/support/grants/${grantId}`);
      await reload();
    } catch (err) {
      // The grant is still live: say so where the button is, and leave the button to try again.
      setRevokeError({ grantId, message: `Access was not taken back. ${extractApiErrorMessage(err, "Try again.")}` });
    } finally { setRevoking(null); }
  }

  return (
    <VerseSettingsSectionCard
      id="verse-settings-support"
      sectionKey={sectionKey}
      title={title}
      description="Rora staff cannot look inside your Verse unless you let them."
      innerRef={innerRef}
      variant="panel"
      loadState={loadState}
      onRetry={onRetry}
    >
      {!ownedRows.length ? (
        <div className="main-verse-settings-state">
          <p>{NO_SUPPORT_VERSES_COPY}</p>
        </div>
      ) : null}

      {ownedRows.length > 1 ? (
        <div className="verse-support-picker">
          <label htmlFor="verse-support-verse">Verse</label>
          <select
            id="verse-support-verse"
            className="main-verse-settings-select"
            value={selectedVerseId || ""}
            onChange={(event) => { setRevokeError(null); setSelectedVerseId(Number(event.target.value)); }}
          >
            {ownedRows.map((row) => <option key={row.verseId} value={row.verseId}>{row.name}</option>)}
          </select>
        </div>
      ) : null}

      {loading && selectedVerseId ? <p className="verse-support-note" role="status">Checking…</p> : null}
      {error ? (
        <div className="main-verse-settings-state is-error" role="alert">
          <p>{error}</p>
          <button type="button" className="main-verse-settings-inline-btn" onClick={() => { void reload(); }}>Retry</button>
        </div>
      ) : null}

      {data ? (
        <>
          {/* A decision, only when there is one. */}
          {pending.map((request) => (
            <RequestDecision
              key={request.requestId}
              verseId={selectedVerseId}
              request={request}
              catalog={data.capabilityCatalog}
              presets={data.durationPresets}
              onDone={reload}
            />
          ))}

          {liveGrants.length ? (
            <div className="verse-support-live">
              <p className="verse-support-label">Currently allowed</p>
              {liveGrants.map((grant) => (
                <div key={grant.grantId} className="verse-support-grant">
                  <p className="verse-support-grant__purpose">“{grant.purpose}”</p>
                  <ul className="verse-support-caps verse-support-caps--plain">
                    {grant.capabilities.map((capability) => (
                      <li key={capability.capabilityId}>
                        <strong>{capability.label}</strong>
                        <small>{capability.detail}</small>
                      </li>
                    ))}
                  </ul>
                  <p className="verse-support-note">
                    Ends {formatWhen(grant.expiresAt)} · {remaining(grant.expiresAt)}
                    {grant.usage?.allowed ? ` · looked at ${grant.usage.allowed} time${grant.usage.allowed > 1 ? "s" : ""}` : " · not used yet"}
                  </p>
                  <button
                    type="button" className="verse-support-btn verse-support-btn--danger"
                    disabled={revoking === grant.grantId}
                    onClick={() => { void revoke(grant.grantId); }}
                  >
                    {revoking === grant.grantId ? "Taking it back…" : "Take access back"}
                  </button>
                  <ErrorToast message={revokeError?.grantId === grant.grantId && !revoking ? revokeError.message : ""} id="verse-support-revoke-error" />
                </div>
              ))}
            </div>
          ) : null}

          {/* The quiet state, which is almost always the state. */}
          {!pending.length && !liveGrants.length ? (
            <p className="verse-support-note verse-support-note--calm">
              Nobody at Rora has access to your Verse. If someone needs to look at something to help you,
              they have to ask, and you decide.
            </p>
          ) : null}

          {history.length ? (
            <details className="verse-support-history">
              <summary>What has been looked at ({history.length})</summary>
              <ul>
                {history.map((entry, index) => (
                  <li key={`${entry.occurredAt}-${index}`}>
                    <span>{formatWhen(entry.occurredAt)}</span>
                    <strong>{entry.capability}</strong>
                    {entry.outcome === "denied" ? <em> — refused</em> : null}
                    <small>“{entry.purpose}”</small>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <p className="verse-support-note">{data.posture?.note}</p>
        </>
      ) : null}
    </VerseSettingsSectionCard>
  );
}
