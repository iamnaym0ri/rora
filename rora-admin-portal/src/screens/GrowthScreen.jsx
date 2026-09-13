import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CategoryBars from "../components/CategoryBars.jsx";
import LiveStatus from "../components/LiveStatus.jsx";
import PageHeading from "../components/PageHeading.jsx";
import PortalTime from "../components/PortalTime.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import { api } from "../lib/api.js";
import { describeCount } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";
import { useLiveTopic } from "../portal/PortalLiveContext.jsx";

// PLATFORM GROWTH — is the platform growing, and is anyone using it?
//
// Everything on this screen is a COUNT computed when it is asked for. Two
// kinds, kept apart on purpose:
//
//   RECONSTRUCTION — accounts that exist today, by the day they were created,
//   and the running total. Complete for every surviving account, but not a
//   historical ledger: an erased account stops counting on the day it joined.
//
//   LEDGER — from the dated baseline onward, registrations and deletions are
//   counted transactionally on the day they happen and never rewritten. Days
//   before the baseline were not measured and are drawn as gaps, not zeros.
//
// Activity is an ESTIMATE from retained live sessions: a session that expired
// or was revoked leaves no evidence, so those figures can only undercount.
//
// The newest accounts by handle are identifiable rows; they come from their
// own endpoint with its own check, and only for operators who may browse
// accounts at all.
//
// It updates three ways, and says which one it is using: the `growth` stream
// topic fires the moment an account is created (the signup path emits it), the
// server's watcher catches a signup completed elsewhere within seconds, and a
// once-a-minute refresh covers everything else — including the stream being
// down, which the Live marker shows rather than hides.

const RANGE_PRESETS = [
  { id: "7", label: "7 days", days: 7 },
  { id: "30", label: "30 days", days: 30 },
  { id: "90", label: "90 days", days: 90 },
  { id: "365", label: "12 months", days: 365 },
];

const FALLBACK_REFRESH_MS = 60_000;
const SIGNUP_FLASH_MS = 8_000;

const CHANNEL_LABEL = {
  password: "Email & password",
  google: "Google",
  discord: "Discord",
  unknown: "Not recorded",
};

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function rangeFor(days) {
  const today = new Date();
  const from = new Date(today.getTime() - (days - 1) * 86_400_000);
  return { from: dayKey(from), to: dayKey(today) };
}

function formatPercent(change) {
  const pct = Math.round(change * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

/**
 * Change against the previous period of the same length.
 *
 * `change` is null when the previous period had nobody — "up from nothing" is
 * not a percentage — and the delta says so in words instead of printing
 * +Infinity%.
 */
function Delta({ change, previous, periodLabel }) {
  const prior = describeCount(previous);
  if (!prior.known) return null;
  if (change === null || change === undefined) {
    return (
      <span className="growth-delta growth-delta--flat">
        {prior.text} in the previous {periodLabel}
      </span>
    );
  }
  const tone = change > 0 ? "up" : change < 0 ? "down" : "flat";
  return (
    <span className={`growth-delta growth-delta--${tone}`}>
      {formatPercent(change)} vs previous {periodLabel} ({prior.text})
    </span>
  );
}

/** A headline figure that says "unavailable" rather than inventing a zero. */
function Figure({ label, value, hint, children, emphasis = false, format = (raw) => raw.toLocaleString() }) {
  const described = describeCount(value);
  return (
    <div className={`audience-figure${described.known ? "" : " audience-figure--unknown"}${emphasis ? " growth-figure--emphasis" : ""}`}>
      <span className="audience-figure__label">{label}</span>
      <strong className="audience-figure__value">
        {described.known ? format(Number(value)) : "unavailable"}
      </strong>
      {children}
      {hint ? <span className="audience-figure__hint">{hint}</span> : null}
    </div>
  );
}

export default function GrowthScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [signupAt, setSignupAt] = useState(null);
  const [recent, setRecent] = useState(null);
  const flashTimer = useRef(null);
  const { hasAnyAction } = usePortal();
  const mayBrowseAccounts = hasAnyAction(["view_user_history"]);

  const rangeId = RANGE_PRESETS.some((preset) => preset.id === searchParams.get("range"))
    ? searchParams.get("range")
    : "30";
  const preset = RANGE_PRESETS.find((entry) => entry.id === rangeId);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const { from, to } = rangeFor(preset.days);
      const [aggregate, identifiable] = await Promise.all([
        api.get("/platform/growth", { query: { from, to } }),
        // Identifiable rows are a separate read behind a separate check; an
        // operator without it sees the counts and no list.
        mayBrowseAccounts ? api.get("/platform/growth/recent").catch(() => null) : Promise.resolve(null),
      ]);
      setPayload(aggregate);
      setRecent(identifiable?.recent ?? null);
      setError(null);
    } catch (loadError) {
      setError({
        message: loadError?.message || "The growth figures could not be loaded.",
        code: loadError?.code || loadError?.payload?.code || "",
      });
      if (!silent) setPayload(null);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [preset.days, mayBrowseAccounts]);

  useEffect(() => { load(); }, [load, reloadKey]);

  // LIVE. A frame says "an account was created" — a time, not a who — and
  // the screen refetches the counts through the endpoint that checks its tier.
  //
  // The flash is shown only for a signup NEWER than the one the screen already
  // knows about. The watcher emits once on first connect (its revision goes
  // from unset to a value), and a banner saying "someone just signed up" on
  // every page load would be a lie told by a heartbeat.
  const lastSignupRef = useRef(null);
  lastSignupRef.current = payload?.summary?.lastSignupAt || lastSignupRef.current;
  const { isLive } = useLiveTopic("growth", (entry) => {
    const at = entry?.data?.at || entry?.data?.latestSignupAt || null;
    const known = lastSignupRef.current ? Date.parse(lastSignupRef.current) : 0;
    const newer = at && Number.isFinite(Date.parse(at)) && Date.parse(at) > known;
    if (newer || entry?.data?.change === "signup") {
      setSignupAt(at || new Date().toISOString());
      window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setSignupAt(null), SIGNUP_FLASH_MS);
    }
    load({ silent: true });
  });
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  // FALLBACK. One request a minute while the tab is visible, whether or not
  // the stream is up: a departure does not move the stream's revision, and a
  // screen that only listened would describe a platform that never shrinks.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load({ silent: true });
    }, FALLBACK_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const series = payload?.series || [];
  const summary = payload?.summary || {};
  const active = payload?.active || {};
  const period = payload?.period || {};
  const baseline = payload?.baseline || null;

  const channels = useMemo(
    () => (payload?.channels || []).map((entry) => ({ key: entry.key, label: entry.label || CHANNEL_LABEL[entry.key] || entry.key, value: entry.value })),
    [payload],
  );

  const migrationMissing = error?.code === "growth_migration_missing";

  return (
    <section className="screen-panel screen-panel--system">
      <PageHeading>
        <LiveStatus topic="growth" />
        <button type="button" className="button button--ghost" onClick={() => setReloadKey((key) => key + 1)} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </PageHeading>

      <div className="toolbar toolbar--compact">
        <div className="segmented" role="group" aria-label="Period">
          {RANGE_PRESETS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`segmented__option${entry.id === rangeId ? " is-active" : ""}`}
              aria-pressed={entry.id === rangeId}
              onClick={() => {
                const params = new URLSearchParams(searchParams);
                params.set("range", entry.id);
                setSearchParams(params);
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {payload ? (
          <span className="muted audience-range">
            {payload.range.from} → {payload.range.to} · UTC days · counted <PortalTime value={payload.takenAt} seconds />
          </span>
        ) : null}
      </div>

      {signupAt ? (
        <p className="growth-flash" role="status">
          <StatusBadge tone="success">New account</StatusBadge>
          <span>Someone just signed up — <PortalTime value={signupAt} relative />. The figures below have been refreshed.</span>
        </p>
      ) : null}

      {error && !migrationMissing ? <div className="inline-error" role="alert">{error.message}</div> : null}

      {migrationMissing ? (
        <div className="inline-hint inline-hint--warning" role="alert">
          <strong>The growth functions have not been created in the database yet.</strong>{" "}
          {error.message} Run <code>node scripts/applyPlatformGrowth.mjs apply</code> from <code>backend-logic/</code>, then <code>verify</code>.
        </div>
      ) : null}

      {loading && !payload ? <div className="empty-state">Counting accounts…</div> : null}

      {payload ? (
        <>
          <h2 className="section-subheading">
            Accounts
            <span className="section-subheading__count">
              {summary.firstSignupAt ? <>first signup <PortalTime value={summary.firstSignupAt} /></> : "no accounts yet"}
            </span>
          </h2>
          <div className="audience-figures">
            <Figure
              label="Total accounts"
              value={summary.totalAccounts}
              emphasis
              hint={describeCount(summary.pendingDeletion).known && summary.pendingDeletion > 0
                ? `${describeCount(summary.pendingDeletion).text} of these have asked to be deleted and will stop counting when purged.`
                : "Every account that exists right now. An erased account is purged and stops counting everywhere."}
            />
            <Figure
              label="New today"
              value={summary.newToday}
              hint={describeCount(summary.newYesterday).known
                ? `UTC day so far · ${describeCount(summary.newYesterday).text} yesterday`
                : "UTC day so far"}
            />
            <Figure label="Last 7 days" value={summary.new7d}>
              <Delta change={summary.change7d} previous={summary.prev7d} periodLabel="7 days" />
            </Figure>
            <Figure label="Last 30 days" value={summary.new30d}>
              <Delta change={summary.change30d} previous={summary.prev30d} periodLabel="30 days" />
            </Figure>
          </div>

          <h2 className="section-subheading">
            In use
            <span className="section-subheading__count">
              {describeCount(active.liveSessions).known
                ? `estimate · ${describeCount(active.liveSessions).text} retained session${active.liveSessions === 1 ? "" : "s"} across ${describeCount(active.withSession).text} account${active.withSession === 1 ? "" : "s"}`
                : "sessions unavailable"}
            </span>
          </h2>
          <div className="audience-figures">
            <Figure label="Online now" value={active.online15m} emphasis hint="Accounts with a retained session used in the last 15 minutes. An estimate: a signed-out or expired session leaves no trace." />
            <Figure label="Active today" value={active.active24h} hint="Retained sessions used in the last 24 hours. Can only undercount." />
            <Figure label="Active this week" value={active.active7d} hint="Retained sessions used in the last 7 days. Can only undercount." />
            <Figure
              label="Active this month"
              value={active.active30d}
              hint={`Retained sessions used in the last 30 days. The store forgets after ${active.windowDays ?? 30} days, so this is the widest window there is — still an estimate.`}
            />
          </div>

          <div className="audience-charts">
            <div className="audience-chart">
              <h2 className="section-subheading">
                Registrations per day
                <span className="section-subheading__count">
                  {describeCount(period.registrationsInRange).known
                    ? `${describeCount(period.registrationsInRange).text} registered · ${describeCount(period.deletionsInRange).text} deleted · ${period.measuredDays} of ${period.days} days measured`
                    : `not yet measured · ${describeCount(period.newInRange).text} surviving accounts created in this period`}
                </span>
              </h2>
              {/* Two lines, two meanings. The ledger line breaks before the
                  baseline because those days were not measured; the
                  reconstruction line covers every day but forgets erased
                  accounts. Drawing one line would be a claim neither source
                  can make. */}
              <TimeSeriesChart
                series={series}
                height={200}
                lines={[
                  { key: "registrations", label: "Registered (measured)", tone: "accent" },
                  { key: "newUsers", label: "Created, still here (reconstruction)", tone: "muted" },
                ]}
                emptyLabel="No days in this period."
              />
              {baseline?.day ? (
                <p className="screen-note">
                  Measured from <strong>{baseline.day}</strong> (UTC), when {describeCount(baseline.openingTotal).text} accounts existed. Earlier days are reconstructed from surviving accounts only.
                </p>
              ) : (
                <p className="screen-note">No baseline has been recorded yet, so every day is a reconstruction from surviving accounts.</p>
              )}
            </div>

            <div className="audience-chart">
              <h2 className="section-subheading">
                Total accounts
                <span className="section-subheading__count">
                  {describeCount(period.totalAtStart).known && describeCount(period.totalAtEnd).known
                    ? `${period.totalAtStart.toLocaleString()} → ${period.totalAtEnd.toLocaleString()}`
                    : "—"}
                </span>
              </h2>
              <TimeSeriesChart
                series={series}
                height={200}
                lines={[{ key: "totalUsers", label: "Total accounts", tone: "success" }]}
                emptyLabel="No days in this period."
              />
            </div>
          </div>

          <div className="growth-columns">
            <div className="audience-chart">
              <h2 className="section-subheading">
                Signups by channel
                <span className="section-subheading__count">all time</span>
              </h2>
              <CategoryBars
                entries={channels}
                sort="value"
                tone="accent"
                format={(value) => value.toLocaleString()}
                emptyLabel="No accounts yet."
                label="Accounts by how they signed up"
              />
            </div>

            <div className="audience-chart">
              <h2 className="section-subheading">
                Most recent signups
                <span className="section-subheading__count">{mayBrowseAccounts ? "newest first · identifiable" : "not available to this tier"}</span>
              </h2>
              {!mayBrowseAccounts ? (
                <p className="muted">Account handles need the same access as the Users screen.</p>
              ) : recent === null ? (
                <p className="muted">The recent-signups list could not be loaded.</p>
              ) : recent.length ? (
                <ol className="growth-recent" aria-label="Most recent signups">
                  {recent.map((entry) => (
                    <li key={entry.id} className="growth-recent__row">
                      <Link className="growth-recent__handle" to={`/users/${entry.id}`}>@{entry.username || entry.id}</Link>
                      <span className="growth-recent__channel">{CHANNEL_LABEL[entry.channel] || entry.channel}</span>
                      <span className="growth-recent__when">
                        {entry.createdAt ? <PortalTime value={entry.createdAt} relative /> : "—"}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">No accounts yet.</p>
              )}
            </div>
          </div>

          <p className="screen-note">
            {payload.availability?.note}{" "}
            {isLive
              ? " This screen is live: a new account appears here the moment it is created, and the figures refresh once a minute regardless."
              : " The live connection is not up, so this screen refreshes once a minute; a new account appears within that."}
          </p>
        </>
      ) : null}
    </section>
  );
}
