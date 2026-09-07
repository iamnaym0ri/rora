import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import CategoryBars from "../components/CategoryBars.jsx";
import PageHeading from "../components/PageHeading.jsx";
import PortalTime from "../components/PortalTime.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import { api } from "../lib/api.js";
import { describeCount } from "../lib/format.js";

// PLATFORM AUDIENCE — how the platform is doing, without overstating it.
//
// Four figures an operator checks daily — new signups, returning users, the
// running total and inactive accounts — plus the age distribution.
//
// The design problem this screen exists to solve honestly: the four metrics do
// not share a source, and two of them have a real limitation.
//
//   Signups, totals and ages come from account records. Complete, and
//   derivable for any past day.
//
//   Activity comes from the session store, which is a rolling 30-day window.
//   It answers "who is active now" exactly and "who was active in March" not
//   at all. A day before the daily job started recording has NO activity
//   figure, and drawing that as zero would be a claim about the platform, not
//   a measurement of it.
//
// So every gap is visible, every activity figure is dated, and the age average
// always carries the share of accounts it actually covers.

const RANGE_PRESETS = [
  { id: "7", label: "7 days", days: 7 },
  { id: "30", label: "30 days", days: 30 },
  { id: "90", label: "90 days", days: 90 },
  { id: "365", label: "12 months", days: 365 },
];

const AGE_BAND_LABEL = {
  "16_17": "16–17",
  "18_24": "18–24",
  "25_34": "25–34",
  "35_44": "35–44",
  "45_54": "45–54",
  "55_plus": "55+",
};

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function rangeFor(days) {
  const today = new Date();
  const from = new Date(today.getTime() - (days - 1) * 86_400_000);
  return { from: dayKey(from), to: dayKey(today) };
}

/** A headline figure that says "unavailable" rather than inventing a zero. */
function Figure({ label, value, hint, tone = null, asOf = null, format = (raw) => raw.toLocaleString() }) {
  const described = describeCount(value);
  return (
    <div className={`audience-figure${described.known ? "" : " audience-figure--unknown"}`}>
      <span className="audience-figure__label">{label}</span>
      <strong className="audience-figure__value">
        {described.known ? format(Number(value)) : "unavailable"}
      </strong>
      {hint ? <span className="audience-figure__hint">{hint}</span> : null}
      {asOf ? (
        <span className="audience-figure__asof">
          as of <PortalTime value={`${asOf}T00:00:00.000Z`} />
        </span>
      ) : null}
      {tone ? <StatusBadge tone={tone.tone}>{tone.label}</StatusBadge> : null}
    </div>
  );
}

export default function AudienceScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const rangeId = RANGE_PRESETS.some((preset) => preset.id === searchParams.get("range"))
    ? searchParams.get("range")
    : "30";
  const preset = RANGE_PRESETS.find((entry) => entry.id === rangeId);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { from, to } = rangeFor(preset.days);
      setPayload(await api.get("/platform/audience", { query: { from, to } }));
    } catch (loadError) {
      setError(loadError?.message || "The audience record could not be loaded.");
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [preset.days]);

  useEffect(() => { load(); }, [load, reloadKey]);

  const series = payload?.series || [];
  const summary = payload?.summary || {};
  const coverage = payload?.coverage || {};
  const availability = payload?.availability || {};
  const live = payload?.live || null;

  const ageEntries = useMemo(() => {
    const bands = payload?.ageDistribution?.bands;
    if (!bands) return [];
    return Object.entries(bands).map(([id, count]) => ({
      key: id,
      label: AGE_BAND_LABEL[id] || id,
      value: typeof count === "number" ? count : null,
    }));
  }, [payload]);

  const ageCoverage = payload?.ageDistribution?.coverage ?? summary.ageCoverage ?? null;
  const ageSeries = useMemo(
    () => series.map((entry) => ({ ...entry, averageAge: entry.averageAge ?? null })),
    [series],
  );

  return (
    <section className="screen-panel screen-panel--system">
      <PageHeading>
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
            {payload.range.from} → {payload.range.to} · UTC days
          </span>
        ) : null}
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !payload ? <div className="empty-state">Loading the audience record…</div> : null}

      {/* The record does not exist yet. Said in those words, because an empty
          chart here would read as "this platform has no users". */}
      {payload && !availability.recordTableExists ? (
        <div className="inline-hint inline-hint--warning">
          <strong>The daily audience record has not been created yet.</strong>{" "}
          {availability.note} Apply{" "}
          <code>scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql</code> and schedule{" "}
          <code>node scripts/computeAudienceDaily.mjs</code> to run once a day.
        </div>
      ) : null}

      {payload && availability.recordTableExists ? (
        <>
          <div className="audience-figures">
            <Figure
              label="Total accounts"
              value={summary.totalUsers}
              asOf={summary.totalUsersAsOf}
              hint="Accounts that exist today. An erased account is purged, so a historical total is the record as it stands now."
            />
            <Figure
              label={`New signups · ${preset.label}`}
              value={summary.newUsers}
              hint={summary.newUsersDaysCounted !== undefined && coverage.missingDays
                ? `Counted across ${summary.newUsersDaysCounted} recorded day${summary.newUsersDaysCounted === 1 ? "" : "s"}; ${coverage.missingDays} not recorded.`
                : "Accounts created in this period."}
            />
            <Figure
              label="Returning"
              value={summary.returningUsers}
              asOf={summary.activityAsOf}
              hint="Active on that day and signed up before it. A first-day signup is new, not returning."
            />
            <Figure
              label="Inactive"
              value={summary.inactiveUsers}
              asOf={summary.activityAsOf}
              hint={`No activity in the trailing ${availability.inactiveAfterDays} days.`}
            />
            <Figure
              label="Average age"
              value={summary.averageAge}
              format={(value) => `${value.toFixed(1)} yrs`}
              hint={ageCoverage === null
                ? "No birthday data is available yet."
                : `Across the ${Math.round(ageCoverage * 100)}% of accounts with a recorded birthday.`}
              tone={ageCoverage !== null && ageCoverage < 0.5
                ? { tone: "warning", label: "partial coverage" }
                : null}
            />
          </div>

          {/* Today, computed live and kept apart from the recorded series: it
              is a partial day taken at a different moment, and a chart that
              merged them would draw an incomplete point beside complete ones. */}
          {live ? (
            <p className="audience-live" role="status">
              <StatusBadge tone="neutral">Today so far</StatusBadge>
              <span>
                {describeCount(live.newUsers).text} new signup{live.newUsers === 1 ? "" : "s"} ·{" "}
                {live.activityAvailable
                  ? `${describeCount(live.activeUsers).text} active, ${describeCount(live.returningUsers).text} returning`
                  : "activity unavailable"}
                {" "}— a partial day, measured at <PortalTime value={live.takenAt} seconds />. Not included in the charts below.
              </span>
            </p>
          ) : null}

          {!availability.activityAvailable ? (
            <div className="inline-hint inline-hint--scope" role="note">
              <strong>No activity has been recorded for this period.</strong>{" "}
              Returning, active and inactive figures come from live sessions, which are only kept for{" "}
              {availability.sessionWindowDays} days — so they exist only for days the daily job recorded
              while those sessions were still live. Signup and total figures are unaffected and can be
              backfilled for any past day.
            </div>
          ) : null}

          <div className="audience-charts">
            {/* Signups and activity are kept on SEPARATE axes on purpose.
                Sharing one made the signup line — around a hundred a day —
                flat against the bottom of a scale set by active users at
                seven thousand: the number an operator most wants was the one
                they could not read. A second y-axis on one chart would have
                been worse, because two axes let any two series be drawn to
                look correlated. */}
            <div className="audience-chart">
              <h2 className="section-subheading">
                New signups
                <span className="section-subheading__count">
                  {coverage.recordedDays} of {coverage.days} days recorded
                </span>
              </h2>
              <TimeSeriesChart
                series={series}
                height={200}
                lines={[{ key: "newUsers", label: "New signups", tone: "accent" }]}
                emptyLabel="No day in this period has been recorded yet. Run the daily job to start the record."
              />
            </div>

            <div className="audience-chart">
              <h2 className="section-subheading">
                Active and returning
                <span className="section-subheading__count">
                  {coverage.daysWithActivity} of {coverage.days} days measured
                </span>
              </h2>
              <TimeSeriesChart
                series={series}
                height={200}
                lines={[
                  { key: "activeUsers", label: "Active", tone: "muted" },
                  { key: "returningUsers", label: "Returning", tone: "success" },
                ]}
                emptyLabel="Activity has not been measured for any day in this period."
              />
            </div>

            <div className="audience-chart">
              <h2 className="section-subheading">
                Total accounts
                {summary.growth !== null && summary.growth !== undefined ? (
                  <span className="section-subheading__count">
                    {summary.growth >= 0 ? "+" : ""}{summary.growth.toLocaleString()} over this period
                  </span>
                ) : (
                  <span className="section-subheading__count">growth needs two recorded days</span>
                )}
              </h2>
              <TimeSeriesChart
                series={series}
                height={180}
                lines={[{ key: "totalUsers", label: "Total accounts", tone: "accent" }]}
                emptyLabel="No day in this period has been recorded yet."
              />
            </div>

            <div className="audience-chart">
              <h2 className="section-subheading">
                Inactive accounts
                <span className="section-subheading__count">
                  no activity in {availability.inactiveAfterDays} days
                </span>
              </h2>
              <TimeSeriesChart
                series={series}
                height={180}
                lines={[{ key: "inactiveUsers", label: "Inactive", tone: "warning" }]}
                emptyLabel="Inactivity has not been measured for any day in this period."
              />
            </div>

            <div className="audience-chart">
              <h2 className="section-subheading">
                Average age
                <span className="section-subheading__count">
                  {ageCoverage === null ? "coverage unknown" : `${Math.round(ageCoverage * 100)}% of accounts`}
                </span>
              </h2>
              <TimeSeriesChart
                series={ageSeries}
                height={180}
                lines={[{ key: "averageAge", label: "Average age", tone: "accent" }]}
                format={(value) => `${value.toFixed(1)} yrs`}
                emptyLabel="No birthday data has been recorded for this period."
              />
            </div>
          </div>

          <div className="audience-chart">
            <h2 className="section-subheading">
              Age distribution
              {payload.ageDistribution?.day ? (
                <span className="section-subheading__count">
                  as of {payload.ageDistribution.day}
                </span>
              ) : null}
            </h2>
            {/* `sort="none"` — age bands are an ORDERED scale, so they keep
                16–17 through 55+ rather than being reordered by size. */}
            <CategoryBars
              entries={ageEntries}
              sort="none"
              tone="accent"
              format={(value) => value.toLocaleString()}
              emptyLabel="No account in the record has a usable birthday yet."
              label="Accounts by age band"
            />
            {ageCoverage !== null && ageCoverage < 1 ? (
              <p className="screen-note">
                This distribution covers the {Math.round(ageCoverage * 100)}% of accounts with a recorded
                birthday. It is a real shape for that group and not necessarily the shape of the whole
                user base.
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
