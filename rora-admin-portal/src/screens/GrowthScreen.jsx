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

/**
 * The change chip inside a trend row.
 *
 * A period that is still running has not fallen — it has not finished. Drawing
 * its change beside a whole one would invite exactly that reading, so the
 * current row shows its progress instead of a percentage.
 */
function Change({ value }) {
  if (value === null || value === undefined) return <span className="growth-delta growth-delta--flat">—</span>;
  const tone = value > 0 ? "up" : value < 0 ? "down" : "flat";
  return <span className={`growth-delta growth-delta--${tone}`}>{formatPercent(value)}</span>;
}

/**
 * A week-by-week or month-by-month trend.
 *
 * Three columns that answer three different questions: who arrived (signups),
 * who actually used it (distinct accounts over the period, not a sum of daily
 * counts), and what was built (Verses). A period the recorder did not see every
 * day of is marked partial, because a missing night looks exactly like a drop.
 */
function TrendTable({ rows, label, caption }) {
  if (!rows?.length) return <p className="muted">Nothing recorded yet.</p>;
  return (
    <div className="table-scroll">
      <table className="data-table data-table--compact" aria-label={caption}>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col">Signed up</th>
            <th scope="col">Active</th>
            <th scope="col">Verses</th>
            <th scope="col">Events</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.start}>
              <th scope="row">
                {row.start}
                {!row.complete ? <span className="growth-trend__flag"> so far</span> : null}
                {row.partial && row.complete ? (
                  <span className="growth-trend__flag" title={`${row.daysMeasured} of ${row.daysInSpan} days measured`}> partial</span>
                ) : null}
              </th>
              <td>{describeCount(row.signups).known ? row.signups.toLocaleString() : "—"} <Change value={row.changeSignups} /></td>
              <td>{describeCount(row.activeAccounts).known ? row.activeAccounts.toLocaleString() : "not measured"} <Change value={row.changeActive} /></td>
              <td>{describeCount(row.versesCreated).known ? row.versesCreated.toLocaleString() : "—"} <Change value={row.changeVerses} /></td>
              <td>{describeCount(row.events).known ? row.events.toLocaleString() : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
  // USE. Null until the activity migration is applied — the screen then names
  // it rather than drawing a platform nobody is on.
  const use = payload?.use || null;
  const useUnavailable = payload?.useUnavailable || null;
  const today = use?.today || null;
  const rollup = use?.rollup || null;
  const verses = use?.verses || null;
  const verseSeries = payload?.verseSeries || [];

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
              {rollup
                ? rollup.healthy
                  ? `recorded daily · ${describeCount(rollup.daysStored).text} days kept since ${rollup.firstDay}`
                  : `${describeCount(rollup.missingDays).text} day${rollup.missingDays === 1 ? "" : "s"} not recorded — the nightly job has not run`
                : describeCount(active.liveSessions).known
                  ? `estimate · ${describeCount(active.liveSessions).text} retained session${active.liveSessions === 1 ? "" : "s"} across ${describeCount(active.withSession).text} account${active.withSession === 1 ? "" : "s"}`
                  : "sessions unavailable"}
            </span>
          </h2>

          {useUnavailable ? (
            <div className="inline-hint inline-hint--warning" role="alert">
              <strong>Use is not being recorded yet.</strong> {useUnavailable.reason}{" "}
              Run <code>node scripts/applyGrowthActivity.mjs apply</code> then <code>backfill</code> from <code>backend-logic/</code>.
              The account figures above do not depend on it.
            </div>
          ) : null}

          {rollup && !rollup.healthy ? (
            <div className="inline-hint inline-hint--warning" role="alert">
              <strong>The nightly recorder is behind.</strong> The last day written was {rollup.lastDay || "never"}
              {rollup.lastRunAt ? <> (<PortalTime value={rollup.lastRunAt} relative />)</> : null}, so {describeCount(rollup.missingDays).text} day
              {rollup.missingDays === 1 ? " is" : "s are"} missing from the record below. Those days can still be repaired while their
              evidence lives — run <code>npm run rollup:growthDaily -- --days=7</code>.
            </div>
          ) : null}

          <div className="audience-figures">
            <Figure
              label="Online now"
              value={active.online15m}
              emphasis
              hint="Accounts with a retained session used in the last 15 minutes. An estimate: a signed-out or expired session leaves no trace."
            />
            <Figure
              label="Active today"
              value={today ? today.activeAccounts : active.active24h}
              emphasis
              hint={today
                ? "Accounts that did anything today, counted from live sessions and recorded events together. The UTC day so far."
                : "Retained sessions used in the last 24 hours. Can only undercount."}
            />
            <Figure
              label="Coming back today"
              value={today ? today.returningAccounts : null}
              hint={today
                ? `Of those, the ones who joined before today. ${describeCount(today.newActiveAccounts).text} signed up and used it the same day.`
                : "Needs the daily recorder."}
            />
            <Figure
              label="Active this week"
              value={today ? today.active7d : active.active7d}
              hint="Distinct accounts over the last 7 days — one person who came back four times is one account."
            />
            <Figure
              label="Active this month"
              value={today ? today.active30d : active.active30d}
              hint={`Distinct accounts over the last 30 days. The session store forgets after ${active.windowDays ?? 30} idle days and events after 14, so this can only undercount.`}
            />
            <Figure
              label="Not active in 30 days"
              value={today ? today.inactiveAccounts : null}
              hint={today
                ? `Every account that exists minus those seen in the last 30 days. Silence is not proof of absence — it is the remainder of a figure that undercounts.`
                : "Needs the daily recorder."}
            />
          </div>

          {use ? (
            <div className="audience-charts">
              <div className="audience-chart">
                <h2 className="section-subheading">
                  People using Rora each day
                  <span className="section-subheading__count">last {use.daily.length} days · UTC</span>
                </h2>
                {/* Two lines: everyone active, and the subset who had joined
                    earlier. The gap between them is how much of a day's use is
                    the same people coming back. */}
                <TimeSeriesChart
                  series={use.daily}
                  height={200}
                  lines={[
                    { key: "activeAccounts", label: "Active accounts", tone: "accent" },
                    { key: "returningAccounts", label: "Of those, returning", tone: "success" },
                  ]}
                  emptyLabel="Nothing recorded yet."
                />
                <p className="screen-note">
                  A day with no bar is a day nobody used Rora. A day with a GAP is a day nobody recorded it.
                </p>
              </div>

              <div className="audience-chart">
                <h2 className="section-subheading">
                  Traffic
                  <span className="section-subheading__count">
                    {describeCount(today?.events).known ? `${describeCount(today.events).text} recorded events today` : "—"}
                  </span>
                </h2>
                <TimeSeriesChart
                  series={use.daily}
                  height={200}
                  lines={[{ key: "events", label: "Recorded events", tone: "muted" }]}
                  emptyLabel="Nothing recorded yet."
                />
                <p className="screen-note">
                  Actions Rora records as they happen — opening a Verse, joining one, a friend's activity.
                  Not every page view: this is the floor of what is going on, not the whole of it.
                </p>
              </div>
            </div>
          ) : null}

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

          {verses ? (
            <>
              <h2 className="section-subheading">
                Verses
                <span className="section-subheading__count">
                  {verses.lastAt ? <>newest <PortalTime value={verses.lastAt} relative /></> : "none yet"}
                </span>
              </h2>
              <div className="audience-figures">
                <Figure
                  label="Verses in total"
                  value={verses.total}
                  emphasis
                  hint={`${describeCount(verses.public).text} public · made by ${describeCount(verses.owners).text} account${verses.owners === 1 ? "" : "s"}. A Verse goes with its owner when an account is erased.`}
                />
                {/* Named apart from the account figures above: two "Last 7
                    days" on one screen is a number whose subject the reader
                    has to guess. */}
                <Figure label="Made today" value={verses.newToday} hint="UTC day so far." />
                <Figure label="Made in 7 days" value={verses.new7d}>
                  <Delta change={verses.change7d} previous={verses.prev7d} periodLabel="7 days" />
                </Figure>
                <Figure label="Made in 30 days" value={verses.new30d}>
                  <Delta change={verses.change30d} previous={verses.prev30d} periodLabel="30 days" />
                </Figure>
              </div>

              <div className="audience-charts">
                <div className="audience-chart">
                  <h2 className="section-subheading">
                    Verses made per day
                    <span className="section-subheading__count">{payload.range.from} → {payload.range.to}</span>
                  </h2>
                  <TimeSeriesChart
                    series={verseSeries.map((entry) => ({ ...entry, recorded: true }))}
                    height={200}
                    lines={[{ key: "newVerses", label: "Verses made", tone: "accent" }]}
                    emptyLabel="No days in this period."
                  />
                </div>
                <div className="audience-chart">
                  <h2 className="section-subheading">
                    Verses in total
                    <span className="section-subheading__count">
                      {verseSeries.length ? `${verseSeries[0].totalVerses.toLocaleString()} → ${verseSeries.at(-1).totalVerses.toLocaleString()}` : "—"}
                    </span>
                  </h2>
                  <TimeSeriesChart
                    series={verseSeries.map((entry) => ({ ...entry, recorded: true }))}
                    height={200}
                    lines={[{ key: "totalVerses", label: "Verses in total", tone: "success" }]}
                    emptyLabel="No days in this period."
                  />
                  <p className="screen-note">
                    Counted from the Verses that exist today, so this line falls where one was deleted rather than showing it was ever made.
                  </p>
                </div>
              </div>
            </>
          ) : null}

          {use ? (
            <>
              <h2 className="section-subheading">
                Is Rora growing?
                <span className="section-subheading__count">week by week, then month by month</span>
              </h2>
              {/* Stacked, not side by side: five columns in a half-width
                  column pushes Verses and traffic off the edge behind a
                  horizontal scrollbar, and a figure you have to go looking for
                  is not "at a glance". */}
              <div className="audience-chart">
                <h2 className="section-subheading">
                  By week
                  <span className="section-subheading__count">UTC, Monday to Sunday</span>
                </h2>
                <TrendTable rows={use.weekly} label="Week of" caption="Signups, active accounts and Verses by week" />
              </div>
              <div className="audience-chart">
                <h2 className="section-subheading">
                  By month
                  <span className="section-subheading__count">UTC calendar months</span>
                </h2>
                <TrendTable rows={use.monthly} label="Month" caption="Signups, active accounts and Verses by month" />
              </div>
              <p className="screen-note">
                <strong>Active</strong> is distinct accounts across the whole period, not the sum of its days — one person who came
                back every day is one account, which is why a week's figure is smaller than its days added together. The row for the
                period still running is marked <em>so far</em>: it has not finished, and it has not fallen.
              </p>
            </>
          ) : null}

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
            {use ? `${payload.availability?.useNote} ` : ""}
            {isLive
              ? " This screen is live: a new account appears here the moment it is created, and the figures refresh once a minute regardless."
              : " The live connection is not up, so this screen refreshes once a minute; a new account appears within that."}
          </p>
        </>
      ) : null}
    </section>
  );
}
