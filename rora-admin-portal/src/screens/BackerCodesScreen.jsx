import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { usePortal } from "../portal/PortalContext.jsx";

const STATUS_TONE = {
  active: "accent",
  reserved: "warning",
  redeemed: "neutral",
  revoked: "danger",
  expired: "warning",
};

function StatsPanel({ version, onRefresh }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .get("/fulfillment/backer-codes/stats")
      .then((payload) => {
        if (!cancelled) setStats(payload);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Stats load failed.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [version]);

  function formatLabel(value) {
    return String(value || "").replace(/_/g, " ");
  }

  return (
    <div className="emergency-panel">
      <div className="emergency-panel__header">
        <div><h2>Backer code inventory</h2><p className="screen-note">Counts by status plus the permanent 1000-code lifetime cap.</p></div>
        <button type="button" className="button button--ghost" onClick={onRefresh} disabled={loading}>Refresh</button>
      </div>
      {error ? <div className="inline-error">{error}</div> : null}
      {stats ? (
        <div className="detail-meta-grid">
          {Object.entries(stats).map(([status, count]) => (
            <div key={status}>
              <span className="detail-meta-grid__label">{formatLabel(status)}</span>
              <span>{count}</span>
            </div>
          ))}
        </div>
      ) : loading ? <p>Loading…</p> : null}
    </div>
  );
}

function GeneratePanel({ onGenerated }) {
  const [count, setCount] = useState(100);
  const [tier, setTier] = useState("kickstarter_gradient");
  const [source, setSource] = useState("kickstarter_code_v1");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [armed, setArmed] = useState(false);

  async function run(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/backer-codes/generate", {
        count: Number(count),
        tier: tier.trim(),
        source: source.trim(),
        dryRun,
      });
      setResult(payload);
      setArmed(false);
      if (!dryRun) onGenerated();
    } catch (err) {
      setError(err?.message || "Generation failed.");
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv() {
    if (!result?.codes?.length) return;
    const rows = [["code", "prefix", "last4", "tier", "source"]];
    for (const c of result.codes) rows.push([c.code, c.prefix, c.last4, result.tier, result.source]);
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backer-codes-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="emergency-panel">
      <h2>Generate backer code batch (root)</h2>
      <p className="screen-note">Generates RORA-XXXX-XXXX-XXXX codes. Raw codes are shown ONCE — export the CSV immediately. Rora has a permanent lifetime hard cap of 1000 total backer codes.</p>
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        <label className="stacked-cell"><span>Count (1–1000)</span><input type="number" value={count} onChange={(e) => setCount(e.target.value)} min={1} max={1000} disabled={busy} /></label>
        <label className="stacked-cell"><span>Badge tier</span><input value={tier} onChange={(e) => setTier(e.target.value)} disabled={busy} /></label>
        <label className="stacked-cell"><span>Grant source</span><input value={source} onChange={(e) => setSource(e.target.value)} disabled={busy} /></label>
      </div>

      {!armed ? (
        <div className="inline-actions inline-actions--wrap">
          <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
          <button type="button" className="button button--danger" onClick={() => setArmed(true)} disabled={busy}>Arm generate</button>
        </div>
      ) : (
        <div className="batch-bar__confirm">
          <p>Generate and store <strong>{count}</strong> live codes? Raw codes will be returned ONCE.</p>
          <div className="inline-actions inline-actions--wrap">
            <button type="button" className="button button--danger" onClick={() => run(false)} disabled={busy}>Generate now</button>
            <button type="button" className="button button--ghost" onClick={() => setArmed(false)} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}

      {result ? (
        <div className="stacked-cell">
          {result.dryRun ? (
            <div className="inline-success">Dry run — {result.generated} codes would be inserted.</div>
          ) : (
            <>
              <div className="inline-success">Generated {result.inserted} codes. Export now — they are not retrievable later.</div>
              <button type="button" className="button button--accent" onClick={downloadCsv}>Download CSV</button>
              <details>
                <summary>Preview (first 5)</summary>
                <pre className="mono">{result.codes.slice(0, 5).map((c) => c.code).join("\n")}</pre>
              </details>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function InspectPanel() {
  const [rawCode, setRawCode] = useState("");
  const [codeId, setCodeId] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function inspect() {
    setBusy(true);
    setError("");
    try {
      const payload = await api.post("/fulfillment/backer-codes/inspect", {
        rawCode: rawCode.trim() || null,
        codeId: codeId.trim() || null,
      });
      setResult(payload);
    } catch (err) {
      setError(err?.message || "Inspect failed.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!result?.code?.id) return;
    const reason = window.prompt("Reason for revoking this code (optional):", "");
    setBusy(true);
    setError("");
    try {
      const payload = await api.post(`/fulfillment/backer-codes/${result.code.id}/revoke`, { reason });
      setResult({ code: payload.code });
    } catch (err) {
      setError(err?.message || "Revoke failed.");
    } finally {
      setBusy(false);
    }
  }

  const code = result?.code;

  return (
    <div className="emergency-panel">
      <h2>Inspect / revoke a backer code</h2>
      <p className="screen-note">Look up a code by raw value or numeric id. Revocation takes effect immediately.</p>
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        <input placeholder="Raw code (RORA-XXXX-XXXX-XXXX)" value={rawCode} onChange={(e) => setRawCode(e.target.value)} disabled={busy} />
        <input placeholder="Code id" value={codeId} onChange={(e) => setCodeId(e.target.value)} disabled={busy} />
        <button type="button" className="button button--accent" onClick={inspect} disabled={busy || (!rawCode.trim() && !codeId.trim())}>Inspect</button>
      </div>

      {result && !code ? <div className="empty-state">No code matched.</div> : null}

      {code ? (
        <div className="stacked-cell">
          <div className="detail-meta-grid">
            <div><span className="detail-meta-grid__label">ID</span><span className="mono">{code.id}</span></div>
            <div><span className="detail-meta-grid__label">Prefix/last4</span><span className="mono">{code.code_prefix} … {code.code_last4}</span></div>
            <div><span className="detail-meta-grid__label">Status</span><span><StatusBadge tone={STATUS_TONE[code.status] || "neutral"}>{code.status}</StatusBadge></span></div>
            <div><span className="detail-meta-grid__label">Tier</span><span>{code.badge_tier}</span></div>
            <div><span className="detail-meta-grid__label">Source</span><span>{code.grant_source}</span></div>
            <div><span className="detail-meta-grid__label">Claimed by</span><span className="mono">{code.claimed_by_user_id || "—"}</span></div>
            <div><span className="detail-meta-grid__label">Claimed at</span><span>{code.claimed_at || "—"}</span></div>
            <div><span className="detail-meta-grid__label">Revoked</span><span>{code.revoked_at ? `${code.revoked_at} (${code.revoke_reason || "—"})` : "—"}</span></div>
          </div>
          {code.status !== "revoked" && code.status !== "redeemed" ? (
            <div className="inline-actions inline-actions--wrap">
              <button type="button" className="button button--danger" onClick={revoke} disabled={busy}>Revoke code</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CleanupPanel({ onDone }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/backer-codes/cleanup-reservations");
      setResult(payload);
      onDone?.();
    } catch (err) {
      setError(err?.message || "Cleanup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Release expired code reservations</h2>
      <p className="screen-note">Releases codes whose signup-token reservation has timed out back to active status.</p>
      {error ? <div className="inline-error">{error}</div> : null}
      <div className="inline-actions inline-actions--wrap">
        <button type="button" className="button button--accent" onClick={run} disabled={busy}>{busy ? "Cleaning…" : "Run cleanup"}</button>
      </div>
      {result ? <div className="inline-success">{result.cleaned} reservation(s) released.</div> : null}
    </div>
  );
}

function ManualGrantPanel() {
  const [identifier, setIdentifier] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/backer-badge/grant", { identifier: identifier.trim(), dryRun });
      setResult(payload);
    } catch (err) {
      setError(err?.message || "Grant failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Manual backer badge grant</h2>
      <p className="screen-note">Grants the backer badge to an existing account by id, username, or email. Use only for backers who cannot use a code.</p>
      {error ? <div className="inline-error">{error}</div> : null}

      <label className="stacked-cell">
        <span className="detail-meta-grid__label">Identifier (id / username / email)</span>
        <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} disabled={busy} />
      </label>

      <div className="inline-actions inline-actions--wrap">
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy || !identifier.trim()}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy || !identifier.trim()}>Grant</button>
      </div>

      {result ? (
        <div className="inline-success">
          {result.dryRun
            ? `Dry run — would grant ${result.grantValues?.backer_badge_tier || "badge"} to @${result.username} (${result.email}). Already backer: ${result.alreadyBacker}.`
            : `Granted ${result.backerBadgeTier} to @${result.username}.`}
        </div>
      ) : null}
    </div>
  );
}

export default function BackerCodesScreen() {
  const { hasAnyAction } = usePortal();
  const canGenerate = hasAnyAction(["generate_backer_code_batch"]);
  const canRevoke = hasAnyAction(["revoke_backer_code"]);
  const canCleanup = hasAnyAction(["cleanup_backer_code_reservations"]);
  const canGrant = hasAnyAction(["grant_backer_badge_manual"]);
  const [statsVersion, setStatsVersion] = useState(0);

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin + root</p>
          <h1>Backer Codes</h1>
        </div>
      </div>

      <div className="emergency-stack">
        <StatsPanel version={statsVersion} onRefresh={() => setStatsVersion((v) => v + 1)} />
        {canGenerate ? <GeneratePanel onGenerated={() => setStatsVersion((v) => v + 1)} /> : null}
        {canRevoke ? <InspectPanel /> : null}
        {canCleanup ? <CleanupPanel onDone={() => setStatsVersion((v) => v + 1)} /> : null}
        {canGrant ? <ManualGrantPanel /> : null}
      </div>
    </section>
  );
}
