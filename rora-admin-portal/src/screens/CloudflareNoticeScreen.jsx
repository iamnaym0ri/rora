import { useState } from "react";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { api } from "../lib/api.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";

// Round 2.2.6 S-04: Cloudflare's CSAM Scanning Tool emails the file paths it matched (it has no API). Root pastes
// one path or URL here. The object is withheld at once on every byte path, sealed as evidence without anyone
// viewing it, a case is opened, the owner account is suspended, the report is filed (automated or by hand) and the
// alert goes out. Ids and states only come back; the location is never stored. PS-SAFE-API-756: each notice is a
// resumable intake, so an unfinished one says so (paste it again, or finish it by hand), never "handled".
const ACTION = "record_cloudflare_csam_notice";

async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export default function CloudflareNoticeScreen() {
  const [location, setLocation] = useState("");
  const [step, setStep] = useState("");
  const [result, setResult] = useState(null);

  async function submit(credentials) {
    const value = location.trim();
    const intentToken = await obtainExecutionIntent({
      password: credentials.password, totpCode: credentials.totpCode, action: ACTION,
      targetType: "platform", targetId: "cloudflare-csam-notice",
      scope: { step: "notice", locationSha256: await sha256Hex(value) },
    });
    const outcome = await api.post("/safety/cloudflare-notices", { location: value, intentToken });
    setLocation("");
    setStep("");
    setResult(outcome);
  }

  return (
    <div className="screen">
      <PageHeading title="Cloudflare CSAM notice" />
      <p className="muted">
        Paste one file path or URL from Cloudflare's CSAM Scanning Tool email. The file stops being served at once, is
        sealed as evidence without being shown, and goes through the same handling as any known-content match: case,
        1-year hold, account suspension, report and alert. Do not open the link. Root only; every notice is audited.
      </p>
      {result ? (
        <div className="inline-notice" role="status" data-notice-status={result.status}>
          {result.status === "handled" ? (
            <>Withheld and handled. Case <span className="mono">{result.caseReference || "pending recovery"}</span>
              {result.steps?.reported ? ` · report: ${result.steps.reported}` : ""}{result.resumed ? " · finished from an earlier attempt" : ""}.</>
          ) : null}
          {result.status === "already_handled" && result.outcome === "handled" ? (
            <>This notice was already handled. Case <span className="mono">{result.caseReference || "pending recovery"}</span>.</>
          ) : null}
          {result.status === "already_handled" && result.outcome === "manual" ? "This notice was already handed to you: the file is withheld, and its evidence and report must be finished by hand." : null}
          {result.status === "in_progress" ? "This notice is being handled right now. The file is withheld. Check again in a few minutes." : null}
          {result.status === "incomplete" ? "Withheld, but not finished: Rora could not complete it yet. Paste the same notice again to retry." : null}
          {result.status === "pending_recovery" ? "Withheld. The match is held only locally until recovery stores it; paste the same notice again later to confirm the case." : null}
          {result.status === "stopped" ? "This attempt stopped because a later one took over. The file stays withheld; paste the same notice again to see its state." : null}
          {result.status === "manual" ? (
            <>Withheld, but Rora could not finish it: finish the evidence and the report by hand.
              {result.alerted ? " The owner alert was sent." : " The owner alert could NOT be sent."}</>
          ) : null}
        </div>
      ) : null}
      <div className="detail-card">
        <label className="field">
          <span>File path or URL from the Cloudflare email</span>
          <input type="text" value={location} onChange={(event) => { setLocation(event.target.value); setResult(null); }} spellCheck={false} autoComplete="off" />
        </label>
        {step === "notice" ? (
          <InlineStepUpPanel title="Handle this notice" description="The file is withheld, sealed and handled as a child-safety match."
            confirmLabel="Verify and handle" onSubmit={submit} onCancel={() => setStep("")} />
        ) : (
          <button type="button" className="button" disabled={!location.trim()} onClick={() => setStep("notice")}>Handle notice</button>
        )}
      </div>
    </div>
  );
}
