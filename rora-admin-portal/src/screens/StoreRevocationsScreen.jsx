import { useState } from "react";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { api } from "../lib/api.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { MAX_REVOCATIONS_PER_SUBMIT, installIdsDigest, parseRevocationList } from "../lib/storeRevocations.js";

// PS-AGE-API-031: Google Play's revoked parental approvals. Root downloads the
// CSV from Play Console > Age signals > Revoked app approvals and submits it
// here: each matched account's Android age signal is marked revoked and the
// account is held for review. Only counts come back; the ids are never shown
// again or stored by the portal.
const ACTION = "apply_store_age_revocations";

export default function StoreRevocationsScreen() {
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState(null);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  function read(value) {
    setText(value);
    setResult(null);
    setError("");
    setParsed(value.trim() ? parseRevocationList(value) : null);
  }

  async function readFile(file) {
    if (!file) return;
    read(await file.text());
  }

  async function apply(credentials) {
    const installIds = parsed.installIds;
    const installIdsSha256 = await installIdsDigest(installIds);
    const intentToken = await obtainExecutionIntent({
      password: credentials.password, totpCode: credentials.totpCode, action: ACTION,
      targetType: "platform", targetId: "store-age-revocations",
      scope: { step: "apply", count: installIds.length, installIdsSha256 },
    });
    try {
      const outcome = await api.post("/age-signals/revocations", { installIds, intentToken });
      read(""); // clears the list (and any earlier result) first
      setStep("");
      setResult(outcome);
    } catch (submitError) {
      // A partial run reports its counts; re-submitting the same list is safe.
      setResult(submitError?.payload && Number.isInteger(submitError.payload.matched) ? submitError.payload : null);
      throw submitError;
    }
  }

  const tooMany = parsed && parsed.installIds.length > MAX_REVOCATIONS_PER_SUBMIT;
  const ready = parsed && parsed.installIds.length > 0 && !tooMany;

  return (
    <div className="screen">
      <PageHeading title="Store revocations" />
      <p className="muted">
        Google Play lists revoked parental approvals by install id (Play Console, Age signals, Revoked app approvals; each
        revocation stays listed for 90 days). Each matched account is held for review. Root only; every submission is
        recorded in the audit log.
      </p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {result ? (
        <div className={result.ok ? "inline-notice" : "inline-error"} role="status">
          {result.ok ? "Applied." : "Not every matched account could be held; submit the same list again."}{" "}
          {result.submitted} submitted, {result.matched} matched, {result.held} held.
        </div>
      ) : null}
      <div className="detail-card">
        <label className="field">
          <span>Revoked app approvals CSV</span>
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(event) => readFile(event.target.files?.[0]).catch(() => setError("The file could not be read."))} />
        </label>
        <label className="field">
          <span>Or paste the CSV, or one install id per line</span>
          <textarea rows={8} value={text} onChange={(event) => read(event.target.value)} spellCheck={false} />
        </label>
        {parsed ? (
          <p className={parsed.invalid || tooMany ? "screen-note screen-note--warning" : "muted"} role="note">
            {parsed.source === "csv" ? "CSV with an installID column" : "A plain list"}: {parsed.rows} row(s), {parsed.installIds.length} distinct install id(s)
            {parsed.invalid ? `, ${parsed.invalid} row(s) that are not install ids (skipped)` : ""}
            {tooMany ? `. At most ${MAX_REVOCATIONS_PER_SUBMIT} per submission; split the list.` : "."}
          </p>
        ) : null}
        {step === "apply" ? (
          <InlineStepUpPanel title="Apply these revocations" description={`${parsed?.installIds.length || 0} install id(s). Every matched account is held until a reviewer lifts it.`}
            confirmLabel="Verify and apply" onSubmit={apply} onCancel={() => setStep("")} />
        ) : (
          <button type="button" className="button" disabled={!ready} onClick={() => setStep("apply")}>Apply revocations</button>
        )}
      </div>
    </div>
  );
}
