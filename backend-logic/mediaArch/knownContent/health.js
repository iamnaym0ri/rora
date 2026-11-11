// KNOWN-CONTENT HEALTH (brief §5): scan success rate and latency for /health,
// and an owner alert when failures are sustained.
//
// Public-safe by construction: counts, rates, latencies, timestamps and
// configuration PRESENCE only. Match counts are deliberately absent from the
// public endpoint (a public match counter would itself be sensitive); matches
// are in the case queue and the owner's alert.
import { sendTransactionalEmail } from "../../roraArch/services/emailSender.js";
import { KNOWN_CONTENT_ENV } from "./contract.js";

const WINDOW = 200;
const SUSTAINED_MIN_SCANS = 5;
const SUSTAINED_ERROR_RATE = 0.5;
const ALERT_THROTTLE_MS = 15 * 60 * 1000;
const NOT_READY_WINDOW_MS = 10 * 60 * 1000;

function percentile(sorted, p) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

export function createKnownContentHealth({ env = process.env, send = sendTransactionalEmail, now = () => Date.now() } = {}) {
  const scans = [];
  const holds = { not_ready: 0, matcher_error: 0 };
  let lastSuccessAt = null;
  let lastErrorAt = null;
  let lastErrorReason = null;
  let nextAlertAt = 0;
  // Release 2.1 / PS-MON-API-062: `ready: null` means "not checked since this process started". The stage
  // computes readiness in the background on the first /health read (and at every admission), so /health never
  // reports "holding" merely because no upload has arrived yet.
  let readiness = { ready: null, reason: "not_checked" };
  const notReady = [];
  // PhotoDNA switch-on (11 Nov): each provider's own window, so its latency can be read next to the others' (the
  // scan window above times the whole upload, every provider in parallel). Per provider: how long its answer for one
  // batch of an upload took, its errors by reason and its abstentions (a no_match that carries a reason, e.g.
  // photodna_not_hashable). Counts since the process started; never a match count.
  const providers = new Map();
  const countReason = (into, reason) => {
    const key = /^[a-z0-9_.:-]{1,80}$/i.test(String(reason || "")) ? String(reason) : "unknown";
    if (Object.keys(into).length < 50 || Object.hasOwn(into, key)) into[key] = (into[key] || 0) + 1;
  };

  function raiseAlarm(firstLine) {
    if (now() < nextAlertAt) return;
    nextAlertAt = now() + ALERT_THROTTLE_MS;
    const to = String(env?.[KNOWN_CONTENT_ENV.ALERT_EMAIL] || env?.RORA_MEDIA_ALERT_EMAIL || "").trim();
    if (!to) return;
    Promise.resolve(send({
      to,
      purpose: "known_content_attention",
      subject: "Rora upload safety check is failing — uploads are held",
      text: [
        firstLine,
        `Last reason: ${lastErrorReason || "unknown"}.`,
        "Check the API's /health knownContent block and the Railway logs (knownContent.*). Nothing is published while this lasts.",
      ].join("\n"),
    })).catch(() => {});
  }

  function maybeAlert() {
    const recent = scans.slice(-20);
    if (recent.length < SUSTAINED_MIN_SCANS) return;
    const errorRate = recent.filter((s) => !s.ok).length / recent.length;
    if (errorRate < SUSTAINED_ERROR_RATE) return;
    raiseAlarm(`The known-content check (Arachnid Shield) is failing for ${Math.round(errorRate * 100)}% of the last ${recent.length} scans, so image and video uploads are being held.`);
  }

  return Object.freeze({
    setReadiness(value) { readiness = value; },
    recordScan({ ok, latencyMs, reason = null }) {
      const at = now();
      scans.push({ ok: Boolean(ok), latencyMs: Number(latencyMs) || 0 });
      if (scans.length > WINDOW) scans.shift();
      if (ok) lastSuccessAt = at;
      else { lastErrorAt = at; lastErrorReason = reason; holds.matcher_error += 1; }
      maybeAlert();
    },
    recordProviderBatch(provider, { latencyMs, answers = [] } = {}) {
      const id = String(provider || "");
      if (!/^[a-z0-9_.-]{2,40}$/.test(id)) return;
      if (!providers.has(id)) providers.set(id, { latencies: [], errors: {}, abstained: {} });
      const entry = providers.get(id);
      entry.latencies.push(Number(latencyMs) || 0);
      if (entry.latencies.length > WINDOW) entry.latencies.shift();
      for (const answer of Array.isArray(answers) ? answers : []) {
        if (answer?.status === "error") countReason(entry.errors, answer.reason);
        else if (answer?.status === "no_match" && answer.reason) countReason(entry.abstained, answer.reason);
      }
    },
    // iMac review PS-SAFE-API-712: sustained "not ready" holds raise the same
    // owner alarm as sustained scan failures (reason only; no counts of matches).
    recordNotReady(reason) {
      holds.not_ready += 1;
      lastErrorAt = now();
      lastErrorReason = reason;
      notReady.push(now());
      while (notReady.length && now() - notReady[0] > NOT_READY_WINDOW_MS) notReady.shift();
      if (notReady.length >= SUSTAINED_MIN_SCANS) raiseAlarm(`The known-content check is not ready (${reason || "unknown"}), so image and video uploads are being held.`);
    },
    snapshot(describeMatchers = () => []) {
      const latencies = scans.map((s) => s.latencyMs).sort((a, b) => a - b);
      const ok = scans.filter((s) => s.ok).length;
      return {
        state: readiness.ready === true ? "ready" : readiness.ready === null ? "unchecked" : "holding",
        ...(readiness.ready === true ? {} : { reason: readiness.reason }),
        matchers: describeMatchers(),
        window: {
          scans: scans.length,
          successRate: scans.length ? Number((ok / scans.length).toFixed(3)) : null,
          p50Ms: percentile(latencies, 0.5),
          p95Ms: percentile(latencies, 0.95),
        },
        holds: { ...holds },
        lastSuccessAt: lastSuccessAt ? new Date(lastSuccessAt).toISOString() : null,
        lastErrorAt: lastErrorAt ? new Date(lastErrorAt).toISOString() : null,
        lastErrorReason,
        providers: Object.fromEntries([...providers].map(([id, entry]) => {
          const sorted = [...entry.latencies].sort((a, b) => a - b);
          return [id, { window: { batches: sorted.length, p50Ms: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95) },
            errors: { ...entry.errors }, abstained: { ...entry.abstained } }];
        })),
      };
    },
  });
}
