import useCommandOperation from '../../commands/pages/useCommandOperation.js';
import { useCallback, useMemo, useState } from "react";

import axios from "../../axios.jsx";
import {
  CONSENT_ACTION,
  DESTRUCTIVE_ACTION,
  confirmDestructive,
} from "../../commands/commandConfirmation.js";
import { changeVerseServiceBinding } from "../../commands/serviceBindings.js";
import { useVerseServices } from "../../commands/useVerseServices.js";
import { useVerse } from "../../verseContext.js";
import { VERSE_CAPABILITY, can } from "../../commands/verseAuthority.js";
import {
  TelemetryReadState,
  TelemetryValue,
  formatTelemetryValue,
  telemetryEnvelopeState,
  telemetryReason,
} from "./commandPanelTelemetry.jsx";

// Command Panel V2, Phase 5d. The generic render of `GET /verses/:id/services`.
//
// THE PROPERTY THIS FILE EXISTS TO PRESERVE. Everything shown here arrives as
// DATA from each service's own declaration: its label and summary, the label
// and kind of every result, the label of every tapped class, and — for a
// statement — its prose, category and evidence keys. Nothing here names a
// service, branches on a service key, or composes a sentence. A service key
// appears only as an opaque `data-service-key` attribute. The 5a isolation
// grep scans this file for every service key that exists.
//
// THE THREE-STATE RULE, ONE LAYER UP. A result renders through the Phase 4
// primitives: `ok` shows the value, `unavailable` shows the reason, and
// `not_applicable` is OMITTED — which is how a withdrawn statement renders as
// silence while the status rows beside it say why.

function humanizeToken(value) {
  return String(value ?? "").replaceAll("_", " ");
}

function TokenValue({ envelope }) {
  const state = telemetryEnvelopeState(envelope);
  return (
    <span
      className={`v-command-panel-telemetry-value is-${state}`}
      data-role="telemetry-value"
      data-value-state={state}
      title={state === "ok" ? undefined : telemetryReason(envelope)}
    >
      <span className="v-command-panel-telemetry-number">
        {state === "ok" ? humanizeToken(envelope.value) : (state === "not_applicable" ? "n/a" : "Unavailable")}
      </span>
      {state !== "ok" && <span className="v-command-panel-telemetry-reason">{telemetryReason(envelope)}</span>}
    </span>
  );
}

function ResultValue({ result }) {
  if (result?.kind === "state") return <TokenValue envelope={result.envelope} />;
  return <TelemetryValue envelope={result?.envelope} kind={result?.kind || "gauge"} />;
}

function formatWhen(value) {
  if (!value) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return formatTelemetryValue({ state: "ok", value: time }, { kind: "timestamp" });
}

function ResultRow({ result }) {
  return (
    <div
      className="v-command-panel-insights-metric"
      data-role="service-result"
      data-result-key={result.resultKey}
      data-value-state={telemetryEnvelopeState(result.envelope)}
    >
      <ResultValue result={result} />
      <span className="v-command-panel-insights-metric-label">{result.label}</span>
    </div>
  );
}

function Statement({ result, byKey }) {
  const { statement } = result;
  const evidence = (Array.isArray(statement?.evidence) ? statement.evidence : [])
    .map((key) => byKey.get(key))
    .filter(Boolean);
  const covers = result.coversFrom && result.coversTo
    ? `${formatWhen(result.coversFrom)} – ${formatWhen(result.coversTo)}`
    : null;
  return (
    <article
      className="v-command-panel-control-group"
      data-role="service-statement"
      data-result-key={result.resultKey}
      data-category={statement?.category || undefined}
    >
      <div className="v-command-panel-insights-subhead">{result.label}</div>
      <p className="v-command-panel-insights-note" data-role="service-statement-text">{statement.text}</p>
      {covers && (
        <div className="v-command-panel-insights-note" data-role="service-statement-window">
          About {covers}.
        </div>
      )}
      {evidence.length > 0 && (
        <div className="v-command-panel-insights-metrics" data-role="service-statement-evidence">
          {evidence.map((row) => <ResultRow key={row.resultKey} result={row} />)}
        </div>
      )}
    </article>
  );
}

function AttachedService({ service, lifecycle = null, canManage = false }) {
  const byKey = useMemo(
    () => new Map((Array.isArray(service?.results) ? service.results : []).map((row) => [row.resultKey, row])),
    [service],
  );
  const statements = useMemo(
    () => (Array.isArray(service?.results) ? service.results : []).filter((row) => row?.statement != null),
    [service],
  );
  const evidenceKeys = useMemo(
    () => new Set(statements.flatMap((row) => row.statement.evidence || [])),
    [statements],
  );
  // Plain values: not a statement, not a standing statement's evidence, and not
  // `not_applicable` — Phase 4 omits those from ordinary grids, and a withdrawn
  // statement is exactly a value that does not apply right now.
  const values = useMemo(
    () => (Array.isArray(service?.results) ? service.results : [])
      .filter((row) => row?.statement == null
        && !evidenceKeys.has(row.resultKey)
        && telemetryEnvelopeState(row.envelope) !== "not_applicable"),
    [service, evidenceKeys],
  );
  const lastResult = formatWhen(service?.boundaryHealth?.lastResultAt);

  return (
    <section
      className="v-command-panel-metric-family"
      data-role="attached-service"
      data-service-key={service.serviceKey}
      data-service-state={service.state}
    >
      <div className="v-command-panel-insights-subhead">
        {service.label}
        {" · "}
        <span data-role="attached-service-state">{humanizeToken(service.state)}</span>
        {" · "}
        <span data-role="attached-service-mode">{service.ownerManaged ? "owner-managed" : "platform-managed"}</span>
      </div>
      {service.summary && <div className="v-command-panel-insights-note">{service.summary}</div>}
      <div className="v-command-panel-insights-note" data-role="attached-service-boundary">
        {lastResult
          ? `Last result ${lastResult}${service.boundaryHealth?.lastResultOutcome ? ` (${humanizeToken(service.boundaryHealth.lastResultOutcome)})` : ""}.`
          : "This hasn’t reported anything yet."}
        {Array.isArray(service.taps) && service.taps.length > 0 && (
          <>
            {" "}
            {service.taps.map((tap) => `${tap.label}: ${humanizeToken(tap.posture)}`).join("; ")}.
          </>
        )}
      </div>

      {statements.map((row) => <Statement key={row.resultKey} result={row} byKey={byKey} />)}

      {values.length > 0 ? (
        <div className="v-command-panel-insights-metrics" data-role="attached-service-results">
          {values.map((row) => <ResultRow key={`${row.resultKey}:${row.bucketStart}`} result={row} />)}
        </div>
      ) : (
        statements.length === 0 && (
          <div className="v-command-panel-empty" data-role="attached-service-no-results">
            No results yet.
          </div>
        )
      )}

      {canManage && lifecycle && service.ownerManaged && (
        <>
          <LifecycleButtons
            serviceKey={service.serviceKey}
            label={service.label}
            actions={service.state === "paused" ? ["resume", "detach"] : ["pause", "detach"]}
            lifecycle={lifecycle}
          />
          <div className="v-command-panel-insights-note">
            Pausing stops it reading this Verse and keeps what it has produced. Detaching removes its access and reading position; results already produced stay with this Verse.
          </div>
        </>
      )}
      {canManage && lifecycle && !service.ownerManaged && (
        <div className="v-command-panel-insights-note" data-role="service-platform-managed">
          This service is platform-managed. It is not yours to pause or detach.
        </div>
      )}
    </section>
  );
}

// COMMAND PANEL V2 — Phase 6. The lifecycle controls (5d §H10).
//
// PAUSE and DETACH confirm a loss of access. ATTACH asks for explicit consent
// because it grants a service a standing read from this Verse's outlet. Resume
// restores an already accepted grant and remains a direct owner action.
//
// Nothing here names a service: the label in every prompt is the service's own
// declared label, arriving as data.
const CONFIRMED_LIFECYCLE = Object.freeze({
  attach: CONSENT_ACTION.SERVICE_ATTACH,
  pause: DESTRUCTIVE_ACTION.SERVICE_PAUSE,
  detach: DESTRUCTIVE_ACTION.SERVICE_DETACH,
});

const LIFECYCLE_TONE = Object.freeze({
  attach: "write",
  resume: "write",
  pause: "danger",
  detach: "danger",
});

function useServiceLifecycle({ transport, verseId, canManage, reload }) {
  const [pending, setPending] = useState(null);
  const op = useCommandOperation(`verse:${verseId}:service`);
  const [outcome, setOutcome] = useState(null);

  const run = useCallback(async ({ serviceKey, label, action, dataLabels = [] }) => {
    if (!canManage || pending || op.current()) return;
    const confirmation = CONFIRMED_LIFECYCLE[action];
    if (confirmation && !await confirmDestructive(confirmation, { name: label, dataLabels })) {
      return;
    }
    setPending(`${serviceKey}:${action}`);
    setOutcome(null);
    try {
      if (!await op.begin({ serviceKey, label, action, body: {} })) throw new Error('unconfirmed');
      const binding = await changeVerseServiceBinding({ transport, verseId, serviceKey, action });
      if (!op.live()) return;
      await op.settle();
      setOutcome({ tone: "success", message: `${label} is now ${String(binding.state || action).replaceAll("_", " ")}.` });
      if (typeof reload === "function") await reload();
    } catch (error) {
      if (error?.status >= 400 && error?.status < 500 || error?.status === 503) await op.settle();
      setOutcome({
        tone: "error",
        message: `${label}: ${error?.message || "that change could not be made."}`,
        traceId: error?.traceId || null,
      });
    } finally {
      setPending(null);
    }
  }, [canManage, pending, transport, verseId, reload, op]);

  const check = async () => {
    const submission = op.current(); if (!submission || pending) return;
    setPending('checking');
    try {
      const services = await reload();
      const binding = services?.attached?.find(item => item.serviceKey === submission.serviceKey);
      const expected = { attach: 'active', resume: 'active', pause: 'paused', detach: 'detached' }[submission.action];
      if (services?.state === 'ok' && binding?.state === expected) {
        await op.settle(submission.operationId); setOutcome({ tone: 'success', message: 'The saved add-on state confirms your change.' });
      } else setOutcome({ tone: 'error', message: 'The previous change is still unconfirmed. Nothing was resent.' });
    } finally { setPending(null); }
  };
  return { run, pending: pending || (op.pending ? 'unconfirmed' : null), outcome, unconfirmed: !!op.pending, check };
}

function LifecycleButtons({ serviceKey, label, actions, lifecycle, dataLabels = [] }) {
  return (
    <div className="v-command-panel-service-actions" data-role="service-lifecycle-actions">
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          data-role="service-lifecycle-action"
          data-action={action}
          data-tone={LIFECYCLE_TONE[action] || "neutral"}
          disabled={lifecycle.pending != null}
          onClick={() => { void lifecycle.run({ serviceKey, label, action, dataLabels }); }}
        >
          {lifecycle.pending === `${serviceKey}:${action}`
            ? "Working…"
            : action.charAt(0).toUpperCase() + action.slice(1)}
        </button>
      ))}
    </div>
  );
}

export function AttachedServicesSection({
  state,
  transport = null,
  verseId = null,
  canManage = false,
  section = null,
}) {
  const { status, services, error, reload } = state || {};
  const lifecycle = useServiceLifecycle({ transport, verseId, canManage, reload });

  if (status !== "ready") {
    return (
      <div className="v-command-panel-control-group" data-role="command-panel-services">
        <div className="v-command-panel-insights-subhead">Add-ons</div>
        <TelemetryReadState status={status} error={error} onRetry={reload} label="attached services" />
      </div>
    );
  }

  if (services?.state === "unavailable") {
    return (
      <div className="v-command-panel-control-group" data-role="command-panel-services">
        <div className="v-command-panel-insights-subhead">Add-ons</div>
        <div
          className="v-command-panel-insights-note is-unavailable"
          data-role="services-source-unavailable"
          data-value-state="unavailable"
        >
          <strong>Unavailable</strong>
          <span>{telemetryReason({ state: "unavailable", reason: services.reason })}</span>
          {typeof reload === "function" && (
            <button type="button" className="v-command-panel-insights-retry" onClick={reload}>Retry</button>
          )}
        </div>
      </div>
    );
  }

  const belongsHere = (service) => !section || service?.panelSection === section;
  const attached = (Array.isArray(services?.attached) ? services.attached : []).filter(belongsHere);
  const available = (Array.isArray(services?.available) ? services.available : []).filter(belongsHere);

  // A schema-v1 backend does not carry placement. Omitting the block is safer
  // than guessing from an opaque service key and putting it back in Insights.
  if (section && attached.length === 0 && available.length === 0) return null;

  return (
    <div
      className="v-command-panel-control-group"
      data-role="command-panel-services"
      data-panel-section={section || "unspecified"}
    >
      <div className="v-command-panel-insights-subhead">Add-ons</div>
      <div className="v-command-panel-insights-note">
        Optional tools for this Verse. Each tool explains what it reads before you switch it on.
      </div>
      {attached.length === 0 ? (
        <div className="v-command-panel-empty" data-role="services-none-attached">
          No add-on is switched on here.
        </div>
      ) : attached.map((service) => (
        <AttachedService
          key={service.serviceKey}
          service={service}
          lifecycle={lifecycle}
          canManage={canManage}
        />
      ))}

      {lifecycle.unconfirmed && <button type="button" onClick={lifecycle.check}>Check saved add-on</button>}
      {lifecycle.outcome && (
        <div
          className={`v-command-panel-members-feedback is-${lifecycle.outcome.tone}`}
          role={lifecycle.outcome.tone === "error" ? "alert" : "status"}
          data-role="service-lifecycle-outcome"
        >
          {lifecycle.outcome.message}
          {lifecycle.outcome.traceId ? ` (${lifecycle.outcome.traceId})` : ""}
        </div>
      )}
      {available.length > 0 && (
        <div data-role="services-available">
          <div className="v-command-panel-insights-subhead">Available to switch on</div>
          <ul className="v-command-panel-setup-list">
            {available.map((service) => {
              const classes = Array.isArray(service.classLabels) ? service.classLabels : [];
              const identityBearing = classes.filter((entry) => entry.carriesActorIdentity === true);
              return (
                <li key={service.serviceKey} data-service-key={service.serviceKey}>
                  <strong>{service.label}</strong>
                  {service.summary ? ` — ${service.summary}` : ""}
                  {" "}
                  <small>({service.ownerManaged ? "owner-managed" : "platform-managed"})</small>
                  {classes.length > 0 && (
                    <div className="v-command-panel-insights-note" data-role="service-would-read">
                      Would read: {classes.map((entry) => entry.label).join(", ")}.
                      {identityBearing.length > 0
                        ? ` ${identityBearing.length === 1 ? "One of those carries" : "Some of those carry"} who did it, not just how much.`
                        : " None of those carries who did it."}
                    </div>
                  )}
                  {canManage && service.ownerManaged && (
                    <LifecycleButtons
                      serviceKey={service.serviceKey}
                      label={service.label}
                      actions={["attach"]}
                      lifecycle={lifecycle}
                      dataLabels={classes.map((entry) => entry.label).filter(Boolean)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Section host for service lifecycle controls. Placement travels in each
 * declaration/response; this wrapper knows only the platform section it is
 * rendering and never a service identity.
 */
export function CommandPanelServicesForSection({ section }) {
  const { verseId, verseActor } = useVerse();
  const servicesState = useVerseServices({ transport: axios, verseId, enabled: can(verseActor, VERSE_CAPABILITY.SERVICES_VIEW) });
  return (
    <AttachedServicesSection
      state={servicesState}
      transport={axios}
      verseId={verseId}
      canManage={can(verseActor, VERSE_CAPABILITY.SERVICES_MANAGE)}
      section={section}
    />
  );
}
