// PLATFORM AUDIENCE — THE DEFINITIONS.
//
// Pure functions and a fixed vocabulary. No database, no clock beyond what is
// passed in, so every definition here is testable and every screen, job and
// route agrees on what a word means.
//
// ─── WHAT EACH METRIC IS ACTUALLY MADE OF ──────────────────────────────────
//
// This matters more than usual, because the four metrics do NOT share a source
// and two of them have a real limitation that the UI has to state rather than
// paper over:
//
//   NEW USERS      `rora.created_at` falls on the day. Authoritative, complete,
//                  and derivable for every day the platform has existed.
//
//   TOTAL USERS    accounts created on or before the day that still exist. An
//                  erased account is PURGED — there is no soft-delete column —
//                  so a historical total is "as the record stands today", not
//                  "as it stood then". Honest, and not the same claim.
//
//   ACTIVE USERS   accounts with a live session whose last activity fell on the
//                  day. The session store is a rolling 30-day window
//                  (`rolling: true`, 30-day idle, pruned every 15 minutes), so
//                  it can answer "who was active recently" but holds NO history
//                  beyond that. Activity for a day is therefore only knowable
//                  if something recorded it while it was still in the window.
//                  Days before this feature began recording have NO activity
//                  figure, and `null` is the correct answer for them — not 0.
//
//   RETURNING      active on the day AND created before it. A signup who uses
//                  the product on their first day is new, not returning;
//                  counting them as both is how a growth chart flatters itself.
//
//   INACTIVE       an existing account with no active day in the trailing
//                  window. Needs accumulated history: on the first day this
//                  runs, the honest answer is "not enough history yet", and
//                  reporting the whole user base as inactive would be a lie
//                  about the platform's health rather than a measurement of it.
//
//   AVERAGE AGE    mean whole years from `birth_date`, over the accounts that
//                  HAVE one. The birthday backfill is still in progress, so
//                  coverage is reported beside the number, always. An average
//                  over 12% of the user base is a real number about a small
//                  sample, and presenting it without that is the same class of
//                  defect as a count that describes a page and claims to
//                  describe a platform.
//
// ─── WHAT IS DELIBERATELY NOT STORED ───────────────────────────────────────
//
// The daily record holds COUNTS ONLY. No user ids, no per-user activity trail.
// A per-user activity log would be a new store of personal data with its own
// retention and erasure obligations, and this feature does not need one to
// answer any question it asks. Aggregate counts carry none of that.

/** The metrics a day can carry, and what each one is called on screen. */
export const AUDIENCE_METRICS = Object.freeze({
  NEW_USERS: "newUsers",
  RETURNING_USERS: "returningUsers",
  ACTIVE_USERS: "activeUsers",
  TOTAL_USERS: "totalUsers",
  INACTIVE_USERS: "inactiveUsers",
});

export const METRIC_LABEL = Object.freeze({
  newUsers: "New signups",
  returningUsers: "Returning",
  activeUsers: "Active",
  totalUsers: "Total accounts",
  inactiveUsers: "Inactive",
});

/**
 * Which metrics are derivable for ANY past day from `rora` alone, and which
 * need activity to have been recorded at the time.
 *
 * The distinction is the whole reason a backfill is possible for some columns
 * and dishonest for others.
 */
export const BACKFILLABLE_METRICS = Object.freeze(["newUsers", "totalUsers"]);
export const ACTIVITY_METRICS = Object.freeze(["activeUsers", "returningUsers", "inactiveUsers"]);

/** How many trailing days without activity make an account inactive. */
export const DEFAULT_INACTIVE_AFTER_DAYS = 30;

/** The session store's rolling window. Activity older than this is unknowable. */
export const SESSION_WINDOW_DAYS = 30;

export const AGE_BANDS = Object.freeze([
  { id: "16_17", label: "16–17", min: 16, max: 17 },
  { id: "18_24", label: "18–24", min: 18, max: 24 },
  { id: "25_34", label: "25–34", min: 25, max: 34 },
  { id: "35_44", label: "35–44", min: 35, max: 44 },
  { id: "45_54", label: "45–54", min: 45, max: 54 },
  { id: "55_plus", label: "55+", min: 55, max: 200 },
]);

export const MAX_RANGE_DAYS = 365;
export const DEFAULT_RANGE_DAYS = 30;

/**
 * A UTC day key, `YYYY-MM-DD`. The whole feature is keyed on these.
 *
 * `null` and `undefined` are refused explicitly, because `new Date(null)` is
 * the EPOCH, not an invalid date — an absent range bound would have become
 * 1 January 1970 and asked for a fifty-six-year range without erroring once.
 * `new Date(undefined)` is invalid, so only one of the two would have been
 * caught by a NaN check.
 */
export function dayKey(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/** The inclusive list of day keys from `from` to `to`. */
export function dayRange(from, to) {
  const start = dayKey(from);
  const end = dayKey(to);
  if (!start || !end || start > end) return [];

  const days = [];
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (cursor.getTime() <= last.getTime() && days.length <= MAX_RANGE_DAYS + 1) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

// Calendar validation for legacy restricted-record review; not a collection path.
export function ageFromBirthDate(birthDate, asOf = new Date()) {
  if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) return null;
  const reference = asOf instanceof Date ? asOf : new Date(asOf);
  if (Number.isNaN(reference.getTime())) return null;

  let age = reference.getUTCFullYear() - year;
  const monthNow = reference.getUTCMonth() + 1;
  if (monthNow < month || (monthNow === month && reference.getUTCDate() < day)) age -= 1;

  // A negative age is a bad row, not a young user. Refuse it rather than let it
  // drag an average toward zero.
  return age >= 0 && age <= 130 ? age : null;
}

export function ageBandFor(age) {
  if (typeof age !== "number" || !Number.isFinite(age)) return null;
  return AGE_BANDS.find((band) => age >= band.min && age <= band.max)?.id || null;
}

/**
 * Summarise ages into a mean, a median and a band histogram — with coverage.
 *
 * `coverage` is not decoration. An average age over a third of the accounts is
 * a real number about a third of the accounts, and every caller is handed the
 * denominator so it cannot be presented as if it described everyone.
 */
export function summariseAges(birthDates, { asOf = new Date(), totalAccounts = null } = {}) {
  const ages = [];
  let unusable = 0;

  for (const birthDate of birthDates || []) {
    const age = ageFromBirthDate(birthDate, asOf);
    if (age === null || age < 16) unusable += 1; else ages.push(age);
  }

  const denominator = typeof totalAccounts === "number" && Number.isFinite(totalAccounts) && totalAccounts >= 0 ? totalAccounts : null;
  // A mismatched historical denominator cannot produce a credible coverage.
  const validDenominator = denominator !== null && denominator >= ages.length;
  const bands = Object.fromEntries(AGE_BANDS.map((band) => [band.id, 0]));
  for (const age of ages) {
    const band = ageBandFor(age);
    if (band) bands[band] += 1;
  }

  if (!ages.length) {
    return {
      // `null`, not 0. No usable birthday is not an average age of zero.
      averageAge: null,
      medianAge: null,
      bands,
      withBirthDate: 0,
      totalAccounts: denominator,
      coverage: validDenominator && denominator > 0 ? 0 : null,
      unusableBirthDates: unusable,
    };
  }

  const sorted = [...ages].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  return {
    averageAge: Number((ages.reduce((sum, age) => sum + age, 0) / ages.length).toFixed(1)),
    medianAge: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    bands,
    withBirthDate: ages.length,
    totalAccounts: denominator,
    coverage: validDenominator && denominator > 0 ? Number((ages.length / denominator).toFixed(4)) : null,
    unusableBirthDates: unusable,
  };
}

/**
 * Fill a day series so the chart has one entry per day, with the missing ones
 * marked as MISSING rather than as zero.
 *
 * A day the job did not run is not a day with no signups. Drawing it at zero
 * puts a trough in a growth chart that describes an outage, and somebody will
 * read it as a product problem.
 */
export function fillSeries(rows, days) {
  const byDay = new Map((rows || []).map((row) => [row.day, row]));

  return days.map((day) => {
    const row = byDay.get(day);
    if (!row) {
      return {
        day,
        recorded: false,
        newUsers: null,
        returningUsers: null,
        activeUsers: null,
        totalUsers: null,
        inactiveUsers: null,
      };
    }
    return {
      day,
      recorded: true,
      newUsers: numberOrNull(row.new_users ?? row.newUsers),
      returningUsers: numberOrNull(row.returning_users ?? row.returningUsers),
      activeUsers: numberOrNull(row.active_users ?? row.activeUsers),
      totalUsers: numberOrNull(row.total_users ?? row.totalUsers),
      inactiveUsers: numberOrNull(row.inactive_users ?? row.inactiveUsers),
      averageAge: numberOrNull(row.average_age ?? row.averageAge),
      ageCoverage: numberOrNull(row.age_coverage ?? row.ageCoverage),
      ageBands: row.age_bands ?? row.ageBands ?? null,
      // Which metrics this row's job was actually able to compute. A row
      // written before activity recording began carries signup figures and
      // nulls for the rest, and says so.
      activityRecorded: Boolean(row.activity_recorded ?? row.activityRecorded),
    };
  });
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Describe a series so its gaps cannot be misread as data.
 *
 * Every consumer gets the same three counts, and the UI states them rather than
 * drawing a confident line through days that were never measured.
 */
export function describeSeries(series) {
  const total = series.length;
  const recorded = series.filter((entry) => entry.recorded).length;
  const withActivity = series.filter((entry) => entry.activityRecorded).length;

  return {
    days: total,
    recordedDays: recorded,
    missingDays: total - recorded,
    daysWithActivity: withActivity,
    // A series with no activity days cannot answer "returning" or "inactive"
    // at all, and saying so is the difference between an empty chart and a
    // wrong one.
    activityAvailable: withActivity > 0,
    complete: recorded === total && total > 0,
  };
}

/**
 * The headline figures for a range: the latest known total, the period's
 * signups, and the trailing activity picture.
 *
 * Sums skip missing days rather than treating them as zero, and report how
 * many they skipped.
 */
export function summariseRange(series) {
  const recorded = series.filter((entry) => entry.recorded);
  const withActivity = series.filter((entry) => entry.activityRecorded);
  const latest = [...recorded].reverse().find((entry) => entry.totalUsers !== null) || null;
  const latestActivity = [...withActivity].reverse()[0] || null;

  const sum = (key, source) => {
    const values = source.map((entry) => entry[key]).filter((value) => value !== null);
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  };

  const newInPeriod = sum("newUsers", recorded);
  // Growth needs two DISTINCT known ends. From a single recorded day the first
  // and the last are the same row, and reporting their difference as 0 would
  // claim the platform did not grow over a period nobody measured.
  const withTotals = recorded.filter((entry) => entry.totalUsers !== null);
  const firstTotal = withTotals.length >= 2 ? withTotals[0].totalUsers : null;
  const latestTotal = latest?.totalUsers ?? null;

  return {
    totalUsers: latestTotal,
    totalUsersAsOf: latest?.day || null,
    newUsers: newInPeriod,
    newUsersDaysCounted: recorded.filter((entry) => entry.newUsers !== null).length,
    // Growth over the range, only when BOTH ends are known. One known end and
    // one guess is not a growth figure.
    growth: firstTotal !== null && latestTotal !== null ? latestTotal - firstTotal : null,
    returningUsers: latestActivity?.returningUsers ?? null,
    activeUsers: latestActivity?.activeUsers ?? null,
    inactiveUsers: latestActivity?.inactiveUsers ?? null,
    activityAsOf: latestActivity?.day || null,
    averageAge: latest?.averageAge ?? null,
    ageCoverage: latest?.ageCoverage ?? null,
  };
}
