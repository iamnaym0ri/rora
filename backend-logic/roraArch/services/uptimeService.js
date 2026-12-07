// 2.2.19z: the admin portal's Uptime page. Reads public.uptime_overview_v1() (migration 68) as service_role; the
// checker on the data VPS writes the rows (infra/vps/uptime-check.py). Nothing here writes.
//
// Uptime % = passing checks / checks made in the window. Coverage = checks made / minutes in the window (one check a
// minute), so a window the checker did not watch reads as unwatched, never as up.
import { supabase } from "../../shared/db.js";

export const UPTIME_TARGETS = Object.freeze([
  { target: "api", label: "API", detail: "api.rorasocial.com/health: 200 and status ok" },
  { target: "app", label: "Web app", detail: "app.rorasocial.com" },
  { target: "site", label: "Website", detail: "rorasocial.com" },
  { target: "admin", label: "Admin portal", detail: "served by the API at its concealed path" },
  // #2729: a database check, not a URL: no media or embedding job waits for the embed worker longer than 10 minutes.
  { target: "media-queue", label: "Media queue", detail: "nothing waits for the embed worker over 10 min" },
  // #2989: read on the data host from the recovery job's status: the nightly point succeeded and was copied off-site
  // within 26 h (a failed point opens an incident and emails the owner, like an outage).
  { target: "recovery", label: "Backups", detail: "nightly recovery point made and copied off-site within 26 h" },
]);
const KNOWN = new Map(UPTIME_TARGETS.map((entry) => [entry.target, entry]));
export const UPTIME_WINDOWS = Object.freeze(["h24", "d7", "d30"]);

const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

export function describeWindow(window) {
  if (!window || !Number.isFinite(window.checks) || window.checks <= 0) {
    return { checks: 0, okChecks: 0, uptimePct: null, coveragePct: 0 };
  }
  return {
    checks: window.checks,
    okChecks: window.okChecks,
    uptimePct: round((100 * window.okChecks) / window.checks, 2),
    coveragePct: round(Math.min(100, (100 * window.checks) / window.minutes), 1),
  };
}

export function shapeOverview(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const seen = new Map((Array.isArray(data.targets) ? data.targets : []).map((entry) => [entry.target, entry]));
  const keys = [...UPTIME_TARGETS.map((entry) => entry.target), ...[...seen.keys()].filter((key) => !KNOWN.has(key))];
  const targets = keys.map((key) => {
    const row = seen.get(key) || null;
    const known = KNOWN.get(key);
    const isTest = Boolean(row?.isTest) || !known;
    const openIncident = row?.openIncident || null;
    return {
      target: key,
      label: known?.label || (isTest ? `TEST target (${key})` : key),
      detail: known?.detail || null,
      isTest,
      state: !row?.last ? "unknown" : openIncident ? "down" : row.last.ok ? "up" : "failing",
      last: row?.last || null,
      openIncident,
      uptime: Object.fromEntries(UPTIME_WINDOWS.map((name) => [name, describeWindow(row?.uptime?.[name])])),
      latency24h: row?.latency24h || null,
    };
  });
  const label = (key) => KNOWN.get(key)?.label || `TEST target (${key})`;
  return {
    generatedAt: data.generatedAt || null,
    targets,
    hourly: Array.isArray(data.hourly) ? data.hourly : [],
    daily: Array.isArray(data.daily) ? data.daily : [],
    incidents: (Array.isArray(data.incidents) ? data.incidents : []).map((incident) => ({ ...incident, label: label(incident.target) })),
    checker: {
      where: "the data VPS (outside Railway and Vercel), every 60 s, 10 s timeout per target",
      incidentRule: "opens on the 2nd failed check in a row, closes on the first pass",
      alerts: "email to the operator address when an incident opens and when it closes",
      blindSpot: "if the data VPS is down the checker cannot run; the API emails after 2 minutes without the database. If both are down at once, no alert is sent.",
      retentionDays: 90,
    },
  };
}

export async function getUptimeOverview({ client = supabase } = {}) {
  const { data, error } = await client.rpc("uptime_overview_v1");
  if (error) {
    const missing = error.code === "PGRST202" || error.code === "42883";
    throw Object.assign(new Error(missing ? "The uptime tables are not installed (migration 68)." : "Uptime records could not be read."),
      { status: 503, code: missing ? "uptime_migration_missing" : "uptime_unavailable" });
  }
  return shapeOverview(data);
}
