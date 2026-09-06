import { useCallback, useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";
import Modal from "../components/Modal.jsx";

// PHASE 4, §50 — THE MOAT, RENDERED.
//
// "The moat should be visible in the UX, not merely hidden in middleware."
//
// So this screen has two columns and they never blend. The left is what the
// PLATFORM knows and governs. The right is what the OWNER governs, and it is
// drawn as locked — with the exact capability that would open each lock and
// the statement that no tier provides it. An operator who has never read the
// architecture should be able to learn the boundary from this page.
//
// When a grant exists, the right column changes state rather than shape: the
// same four rows, now open, with the purpose and expiry the owner chose. The
// moat did not move; a drawbridge came down over it.

const label = (token) => String(token || "—").replaceAll("_", " ");

function VerseRow({ verse, onOpen }) {
  return (
    <div className="control-plane-table__row" role="row">
      <span role="cell">
        <button type="button" className="button button--ghost" onClick={() => onOpen(verse.verseId)}>
          {verse.slug}
        </button>
        <code className="control-plane-reason">verse {verse.verseId} · {verse.recipe}</code>
      </span>
      <span role="cell">
        <StatusBadge tone={verse.status === "active" ? "accent" : "neutral"}>{verse.status.toUpperCase()}</StatusBadge>
        <code className="control-plane-reason">{verse.visibility}</code>
      </span>
      <span role="cell">
        {verse.ownerGoverned
          ? <code className="control-plane-reason">owner #{verse.ownerUserId}</code>
          : <StatusBadge tone="neutral">PLATFORM PREDEFINED</StatusBadge>}
      </span>
      <span role="cell">
        {verse.support?.activeGrants
          ? <StatusBadge tone="warning">{verse.support.activeGrants} ACTIVE GRANT{verse.support.activeGrants > 1 ? "S" : ""}</StatusBadge>
          : <StatusBadge tone="neutral">NO SUPPORT ACCESS</StatusBadge>}
      </span>
    </div>
  );
}

// PHASE 5, §48–§54 — the containment panel.
//
// It renders the CONTRACT, not a promise: the seven surfaces containment
// reaches, and the five it does not. The second list matters more than the
// first for the operator making the decision, because the surfaces that keep
// working are where the harm they are trying to stop would continue — so it is
// never collapsed behind a disclosure the way "advanced options" usually is.
//
// §90's rule applies directly here: do not render a control unless it affects
// runtime in the claimed way. Every button below maps to a registered operation
// with a real verifier, and the claim text beside it is the server's, not this
// file's.
function ContainmentPanel({ verseId }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [typedAck, setTypedAck] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await api.get(`/control-plane/verses/${verseId}/containment`));
      setError("");
    } catch (err) { setError(err?.message || "Containment state could not be read."); }
  }, [verseId]);

  useEffect(() => { load(); }, [load]);

  async function act(verb, body) {
    setBusy(true); setError(""); setNotice("");
    try {
      const outcome = await api.post(`/control-plane/verses/${verseId}/containment/${verb}`, { reason, ...body });
      setNotice(outcome?.ok
        ? `Done, and verified: ${JSON.stringify(outcome.verification?.evidence ?? {})}`
        : `The run did not complete cleanly — ${outcome?.state?.lifecycleText || "see the run"}.`);
      setReason(""); setTypedAck("");
      await load();
    } catch (err) { setError(err?.message || "The request was refused."); }
    finally { setBusy(false); }
  }

  if (error && !state) return <div className="inline-error" role="alert">{error}</div>;
  if (!state) return <div className="empty-state">Loading containment…</div>;

  const history = state.history || [];
  const current = history.find((entry) => entry.to_state !== "normal" && entry === history[0]) || null;
  const contained = history.length ? history[0].to_state !== "normal" : false;
  const contract = state.contract;

  return (
    <div className="ops-runner">
      <h3>Platform containment</h3>
      <p className="screen-note">{contract.claim.limits}</p>

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Current</span>
          <span>{contained
            ? <StatusBadge tone="danger">{history[0].to_state.toUpperCase()}</StatusBadge>
            : <StatusBadge tone="accent">NORMAL</StatusBadge>}</span></div>
        {contained ? (
          <div style={{ gridColumn: "1 / -1" }}>
            <span className="detail-meta-grid__label">Reason</span><span>{history[0].reason}</span>
          </div>
        ) : null}
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="screen-note">{notice}</div> : null}

      <h4>What containment reaches</h4>
      <ul className="control-plane-list">
        {contract.surfaces.map((surface) => (
          <li key={surface.surface}>
            <StatusBadge tone="neutral" outlined>{surface.blocks.join(" + ")}</StatusBadge>{" "}
            <strong>{surface.surface.replaceAll("_", " ")}</strong>
            <code className="control-plane-reason">{surface.effect}</code>
          </li>
        ))}
      </ul>

      <h4>What it does NOT reach</h4>
      <ul className="control-plane-list">
        {contract.notContained.map((entry) => (
          <li key={entry}><StatusBadge tone="warning" outlined>NOT COVERED</StatusBadge> <span>{entry}</span></li>
        ))}
      </ul>

      <div className="ops-runner__field">
        <label htmlFor="containment-reason">Why?</label>
        <input
          id="containment-reason" type="text" value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Recorded permanently, and shown to whoever reviews this later"
        />
      </div>

      {contained ? (
        <div className="ops-runner__actions">
          <button type="button" className="button button--ghost" disabled={busy || reason.trim().length < 12}
            onClick={() => act("release")}>
            Release this Verse
          </button>
          <p className="screen-note">
            Releasing a quarantine requires Root. Releasing a restriction is the same authority that applied it.
          </p>
        </div>
      ) : (
        <>
          <div className="ops-runner__actions">
            <button type="button" className="button button--ghost" disabled={busy || reason.trim().length < 12}
              onClick={() => act("restrict")}>
              Restrict — stop promoting it, admit nobody new
            </button>
          </div>
          <p className="screen-note">{contract.claim.restricted}</p>

          <div className="ops-runner__field">
            <label htmlFor="containment-ack">To quarantine, type QUARANTINE</label>
            <input
              id="containment-ack" type="text" value={typedAck}
              onChange={(e) => setTypedAck(e.target.value)}
              placeholder="QUARANTINE"
            />
          </div>
          <div className="ops-runner__actions">
            <button type="button" className="button button--danger"
              disabled={busy || reason.trim().length < 12 || typedAck.trim().toUpperCase() !== "QUARANTINE"}
              onClick={() => act("quarantine", { typedAck })}>
              Quarantine this Verse
            </button>
          </div>
          <p className="screen-note">{contract.claim.quarantined}</p>
        </>
      )}

      {history.length ? (
        <>
          <h4>History</h4>
          <ul className="control-plane-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <StatusBadge tone="neutral" outlined>{entry.action}</StatusBadge>{" "}
                {entry.from_state} → {entry.to_state}
                <code className="control-plane-reason">
                  <PortalTime value={entry.occurred_at} seconds /> · {entry.actor_tier} · {entry.reason}
                </code>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function EnvelopeDetail({ verseId, onClose }) {
  const [envelope, setEnvelope] = useState(null);
  const [error, setError] = useState("");
  const [purpose, setPurpose] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [capabilities, setCapabilities] = useState([]);
  const [duration, setDuration] = useState(4 * 3600);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      // A `sensitive_read`: the purpose travels with the request and is
      // recorded before anything is disclosed.
      setEnvelope(await api.get(`/control-plane/verses/${verseId}?purpose=${encodeURIComponent(purpose || "platform envelope inspection")}`));
    } catch (err) { setError(err?.message || "Could not inspect this Verse."); }
  }, [verseId, purpose]);

  useEffect(() => { load(); }, [verseId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function requestSupport() {
    setRequesting(true); setError(""); setNotice("");
    try {
      const result = await api.post("/control-plane/verse-support/requests", {
        verseId, capabilities, purpose, durationSeconds: duration,
      });
      setNotice(result?.note || "Request sent to the owner.");
      await load();
    } catch (err) { setError(err?.message || "The request could not be sent."); }
    finally { setRequesting(false); }
  }

  if (error && !envelope) return <div className="inline-error" role="alert">{error}</div>;
  if (!envelope) return <div className="empty-state">Loading Verse…</div>;

  const locks = envelope.ownerInternals?.locked || [];
  const yourGrant = envelope.ownerInternals?.yourGrant || null;

  return (
    <div className="overlay-panel__body">
      <div className="panel-header panel-header--compact">
        <div>
          <p className="eyebrow">Verse {envelope.verseId}</p>
          <h2>{envelope.slug}</h2>
        </div>
      </div>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="screen-note">{notice}</div> : null}

      <div className="verse-moat">
        {/* ── PLATFORM ─────────────────────────────────────────────── */}
        <div className="verse-moat__side">
          <h3>Platform</h3>
          <p className="screen-note">What Rora governs. Admin can see and, where an operation exists, act on this.</p>
          <div className="detail-meta-grid">
            <div><span className="detail-meta-grid__label">Recipe</span><span>{envelope.recipe}</span></div>
            <div><span className="detail-meta-grid__label">Status</span><span>{envelope.status}</span></div>
            <div><span className="detail-meta-grid__label">Visibility</span><span>{envelope.visibility}</span></div>
            <div><span className="detail-meta-grid__label">Payload version</span><span>{envelope.payloadVersion}</span></div>
            <div><span className="detail-meta-grid__label">Created</span><span>{envelope.createdAt}</span></div>
            <div>
              <span className="detail-meta-grid__label">Moderation overlay</span>
              <span>{envelope.moderationOverlay?.present
                ? <StatusBadge tone="warning">{label(envelope.moderationOverlay.visibilityState).toUpperCase()}</StatusBadge>
                : <StatusBadge tone="accent">NONE</StatusBadge>}</span>
            </div>
            <div><span className="detail-meta-grid__label">Active members</span><span>{envelope.capacity?.activeMembers ?? "—"}</span></div>
            <div><span className="detail-meta-grid__label">Resources</span><span>{envelope.capacity?.resources ?? "—"}</span></div>
            <div><span className="detail-meta-grid__label">Attached services</span><span>{envelope.capacity?.attachedServices ?? "—"}</span></div>
          </div>
          <p className="screen-note">
            Counts only. The platform records how much of each thing exists; what those things ARE is on the other side.
          </p>

          {/* PHASE 5 — containment lives on the PLATFORM side of the moat, which
              is the whole architectural claim rendered as a layout decision. */}
          <ContainmentPanel verseId={verseId} />
        </div>

        {/* ── OWNER ────────────────────────────────────────────────── */}
        <div className="verse-moat__side verse-moat__side--owner">
          <h3>Owner-controlled</h3>
          <p className="screen-note">{envelope.ownerInternals?.note}</p>
          <div className="detail-meta-grid">
            <div style={{ gridColumn: "1 / -1" }}>
              <span className="detail-meta-grid__label">Support access</span>
              <span>
                {yourGrant
                  ? <StatusBadge tone="warning">ACTIVE — expires {yourGrant.expiresAt}</StatusBadge>
                  : <StatusBadge tone="neutral">NOT GRANTED</StatusBadge>}
              </span>
            </div>
          </div>
          <ul className="control-plane-list">
            {locks.map((lock) => (
              <li key={lock.capability}>
                <StatusBadge tone={yourGrant ? "accent" : "neutral"}>{yourGrant ? "OPEN" : "LOCKED"}</StatusBadge>{" "}
                <strong>{lock.area}</strong>
                <code className="control-plane-reason">{lock.capability}</code>
              </li>
            ))}
          </ul>

          {!yourGrant && envelope.ownerGoverned ? (
            <div className="ops-runner">
              <p className="screen-note">
                You can ask the owner for bounded, read-only access. Asking is not access:
                nothing activates until they approve, whatever your tier.
              </p>
              <div className="ops-runner__field">
                <label htmlFor="support-purpose">Why do you need it?</label>
                <input
                  id="support-purpose" type="text" value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="The owner will read this exactly as you write it"
                />
              </div>
              <div className="ops-runner__field">
                <label htmlFor="support-caps">What do you need to read?</label>
                <select
                  id="support-caps" multiple value={capabilities}
                  onChange={(e) => setCapabilities([...e.target.selectedOptions].map((o) => o.value))}
                >
                  {locks.map((lock) => <option key={lock.capability} value={lock.capability}>{lock.area}</option>)}
                </select>
              </div>
              <div className="ops-runner__field">
                <label htmlFor="support-duration">For how long?</label>
                <select id="support-duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                  <option value={3600}>1 hour</option>
                  <option value={4 * 3600}>4 hours</option>
                  <option value={24 * 3600}>24 hours</option>
                  <option value={7 * 24 * 3600}>7 days (exceptional)</option>
                </select>
              </div>
              <div className="ops-runner__actions">
                <button
                  type="button" className="button button--ghost"
                  disabled={requesting || purpose.trim().length < 12 || !capabilities.length}
                  onClick={requestSupport}
                >
                  {requesting ? "Sending…" : "Request access from the owner"}
                </button>
              </div>
            </div>
          ) : null}

          {!envelope.ownerGoverned ? (
            <p className="screen-note">
              This Verse is platform-predefined and has no owner, so nobody can grant support access on it.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function VersesScreen() {
  const [inventory, setInventory] = useState(null);
  const [selected, setSelected] = useState(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (status) params.set("status", status);
      setInventory(await api.get(`/control-plane/verses${params.toString() ? `?${params}` : ""}`));
    } catch (err) { setError(err?.message || "The Verse inventory could not be loaded."); }
    finally { setLoading(false); }
  }, [q, status]);

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Mod + admin + root</p>
          <h1>Verses</h1>
        </div>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !inventory ? <div className="empty-state">Loading inventory…</div> : null}

      {inventory ? (
        <div className="emergency-stack">
          <div className="emergency-panel">
            <h2>Platform inventory</h2>
            <p className="screen-note">
              Platform facts only. This list is not a way into anybody&apos;s Verse — every owner-governed area is
              locked until that owner grants access.
            </p>
            <div className="detail-meta-grid">
              <div><span className="detail-meta-grid__label">Total</span><span>{inventory.counts?.total}</span></div>
              <div><span className="detail-meta-grid__label">Active</span><span>{inventory.counts?.active}</span></div>
              <div><span className="detail-meta-grid__label">Archived</span><span>{inventory.counts?.archived}</span></div>
              <div><span className="detail-meta-grid__label">Owner-governed</span><span>{inventory.counts?.ownerGoverned}</span></div>
              <div><span className="detail-meta-grid__label">Platform predefined</span><span>{inventory.counts?.platformPredefined}</span></div>
              <div>
                <span className="detail-meta-grid__label">Live support grants</span>
                <span>{inventory.supportCounts?.grantsNotRevoked ?? "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Pending requests</span>
                <span>{inventory.supportCounts?.pendingRequests ?? "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Support reads recorded</span>
                <span>{inventory.supportCounts?.accessEvents ?? "—"}</span>
              </div>
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Verses ({inventory.verses?.length || 0})</h2>
            {/* Enter used to do nothing here: the effect hook has an empty
                dependency array, so only the Apply button reloaded. */}
            <form className="ops-filters" onSubmit={(event) => { event.preventDefault(); load(); }}>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="slug contains…" aria-label="Search by slug" />
              <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
                <option value="">Any status</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
                <option value="discarded">Discarded</option>
              </select>
              <button type="submit" className="button button--secondary">Apply</button>
            </form>
            <div className="control-plane-table" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">Verse</span>
                <span role="columnheader">Platform status</span>
                <span role="columnheader">Owner</span>
                <span role="columnheader">Support access</span>
              </div>
              {(inventory.verses || []).map((verse) => (
                <VerseRow key={verse.verseId} verse={verse} onOpen={setSelected} />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* R2 / F-42 — selecting a Verse used to INSERT the envelope above the
          list, so the list jumped down by the height of the detail and the
          operator lost their place. The moat needs width, not a slot in the
          list: a wide dialog keeps both columns side by side and the full
          containment contract inspectable, and closing it returns focus to the
          row that opened it. */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        eyebrow="Platform envelope"
        title={`Verse ${selected ?? ""}`}
        size="wide"
      >
        {selected ? <EnvelopeDetail verseId={selected} onClose={() => setSelected(null)} /> : null}
      </Modal>
    </section>
  );
}
