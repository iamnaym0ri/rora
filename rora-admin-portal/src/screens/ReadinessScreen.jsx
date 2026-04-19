import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";

function Row({ label, value, tone = "neutral" }) {
  return (
    <div>
      <span className="detail-meta-grid__label">{label}</span>
      <span>{typeof value === "string" || typeof value === "number" ? value : <StatusBadge tone={tone}>{value ? "YES" : "NO"}</StatusBadge>}</span>
    </div>
  );
}

export default function ReadinessScreen() {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/platform/readiness");
      setSnapshot(payload);
    } catch (err) {
      setError(err?.message || "Readiness load failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const reservations = snapshot?.reservations || {};
  const reservationReadiness = snapshot?.reservationReadiness || {};
  const backer = snapshot?.backerCodes || {};
  const mail = snapshot?.mail || {};

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin + root</p>
          <h1>Platform Readiness</h1>
        </div>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}
      {loading && !snapshot ? <div className="empty-state">Loading snapshot…</div> : null}

      {snapshot ? (
        <div className="emergency-stack">
          <div className="emergency-panel">
            <h2>Reservations</h2>
            <div className="detail-meta-grid">
              <Row label="Reserved" value={reservations.reserved ?? "—"} />
              <Row label="Claimed" value={reservations.claimed ?? "—"} />
              <Row label="Released" value={reservations.released ?? "—"} />
              <Row label="Expired" value={reservations.expired ?? "—"} />
              <Row label="Cancelled" value={reservations.cancelled ?? "—"} />
              <Row label="Confirmation emails pending" value={reservationReadiness.confirmationsPending ?? "—"} />
              <Row label="Reopen invites pending" value={reservationReadiness.reopenPending ?? "—"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Backer codes</h2>
            <div className="detail-meta-grid">
              <Row label="Active" value={backer.active ?? "—"} />
              <Row label="Reserved" value={backer.reserved ?? "—"} />
              <Row label="Redeemed" value={backer.redeemed ?? "—"} />
              <Row label="Revoked" value={backer.revoked ?? "—"} />
              <Row label="Expired" value={backer.expired ?? "—"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Mail delivery</h2>
            <div className="detail-meta-grid">
              <Row label="RESEND_API_KEY present" value={mail.hasResendKey} tone={mail.hasResendKey ? "accent" : "danger"} />
              <Row label="EMAIL_FROM_ADDRESS present" value={mail.hasFromAddress} tone={mail.hasFromAddress ? "accent" : "danger"} />
              <Row label="system_settings table" value={snapshot.system_settings} tone={snapshot.system_settings ? "accent" : "danger"} />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
