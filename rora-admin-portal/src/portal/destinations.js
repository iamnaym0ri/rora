// THE DESTINATION INDEX — one description of where everything is.
//
// R4 / F-37…F-41. The portal had a single flat rail of 26 links, nine of which
// were below the fold at 900px inside a nested scroller that looked static —
// and the nine hidden ones were the entire root-only group, including Emergency
// Controls. Eleven more top-level views had no entry at all: seven of
// Observability's eight sub-views and four of Intelligence's five lived behind
// in-page sub-navs, and nothing in the rail suggested "Platform Observability"
// was eight screens. Two entries, Control Plane and Operations, were two doors
// onto the same 44-operation catalog.
//
// Every destination in the portal is declared here exactly once, with the
// actions that make it visible, the title a browser tab should show, and the
// legacy paths that must keep resolving. The sidebar, the page headings, the
// browser titles and (in R5) the command palette all read this one list, so a
// destination cannot exist in the router and be missing from navigation again.
//
// A workspace is an ORGANISATIONAL label, not an authority boundary.
// `actions` is what governs visibility, and it mirrors the AccessGate on the
// route: a navigation label has never been and must never become a permission.

export const WORKSPACES = [
  {
    id: "today",
    label: "Today",
    blurb: "The work in front of you: the queue, what users reported, and what they appealed.",
  },
  {
    id: "people",
    label: "People",
    blurb: "Accounts and communities. A user is a person on the platform; a Verse is a community with an owner whose authority is not yours.",
  },
  {
    id: "product",
    label: "Product",
    blurb: "What people tell us about Rora itself, and what we publish about how it is moderated.",
  },
  {
    id: "platform",
    label: "Platform",
    blurb: "How the system is behaving, what it has done, and what it is allowed to do.",
  },
  {
    id: "administration",
    label: "Administration",
    blurb: "Configuration, staff and the emergency ladder. An organisational grouping — not every item here is root-only.",
  },
];

/**
 * Every destination, in the order it should appear inside its workspace.
 *
 * `children` are real routes with their own headings, exposed through the
 * hierarchy rather than flattened into another forty-link rail.
 * `legacyPaths` are URLs that existed before this pass and must keep working;
 * `App.jsx` turns each into a redirect and `verify-r4.mjs` walks them.
 */
export const DESTINATIONS = [
  // ── Today ────────────────────────────────────────────────────────────────
  {
    id: "dashboard",
    workspace: "today",
    label: "Dashboard",
    path: "/dashboard",
    title: "Dashboard",
    description: "Moderation volume and queue standing at a glance.",
    actions: ["view_moderation_stats"],
  },
  {
    id: "queue",
    workspace: "today",
    label: "Review Queue",
    path: "/queue",
    title: "Review Queue",
    description: "Content awaiting a moderation decision.",
    actions: ["review_queue"],
    detailPaths: ["/queue/item"],
  },
  {
    id: "reports",
    workspace: "today",
    label: "Reports",
    path: "/reports",
    title: "Reports",
    description: "What users reported, and what was decided.",
    actions: ["handle_reports"],
  },
  // Takedown requests and Held text sat in a "moderation" workspace that
  // WORKSPACES never had, so the sidebar dropped them (#2797). They are
  // review work with deadlines, so they belong beside the queue and reports.
  {
    id: "takedown-requests",
    workspace: "today",
    label: "Takedown requests",
    path: "/takedown-requests",
    title: "Takedown requests",
    description: "TAKE IT DOWN notices with their 48-hour removal deadlines.",
    actions: ["view_takedown_requests"],
  },
  {
    id: "held-texts",
    workspace: "today",
    label: "Held text",
    path: "/held-texts",
    title: "Held text",
    description: "Text the filter held for review. Release sends it as the sender; Refuse keeps it from being sent.",
    actions: ["view_held_texts"],
  },
  {
    id: "safety",
    workspace: "today",
    label: "Child safety",
    path: "/safety",
    title: "Child safety",
    // Says what the screen does NOT do, because that is the part people
    // assume: an internal case is not a report to an authority.
    description: "Internal cases. Resolving one is not a referral to an authority.",
    actions: ["view_child_safety_cases"],
  },
  {
    id: "cloudflare-notice",
    workspace: "today",
    label: "Cloudflare CSAM notice",
    path: "/cloudflare-notice",
    title: "Cloudflare CSAM notice",
    description: "A file Cloudflare's CSAM Scanning Tool matched: withhold, seal and handle it. Root only.",
    actions: ["record_cloudflare_csam_notice"],
  },
  {
    id: "appeals",
    workspace: "today",
    label: "Appeals",
    path: "/appeals",
    title: "Appeals",
    description: "Decisions a user has asked to have reconsidered.",
    actions: ["review_appeals"],
    detailPaths: ["/appeals/"],
  },
  {
    id: "performance",
    workspace: "today",
    label: "Moderator Performance",
    path: "/performance",
    title: "Moderator Performance",
    description: "Decision volume and reversal rate per moderator.",
    actions: ["view_mod_performance"],
  },

  // ── People ───────────────────────────────────────────────────────────────
  {
    id: "users",
    workspace: "people",
    label: "Users",
    path: "/users",
    title: "Users",
    description: "People on the platform. Restrictions, bans and case notes.",
    actions: ["view_user_history"],
    detailPaths: ["/users/"],
  },
  {
    id: "deletion-requests",
    workspace: "people",
    label: "Deletion requests",
    path: "/deletion-requests",
    title: "Deletion requests",
    description: "Completed deletions awaiting verification, and copies found later. Admin and root.",
    actions: ["verify_account_deletion"],
  },
  {
    id: "store-revocations",
    workspace: "people",
    label: "Store revocations",
    path: "/store-revocations",
    title: "Store revocations",
    description: "Google Play's revoked parental approvals: hold each matched account. Root only.",
    actions: ["apply_store_age_revocations"],
  },
  {
    id: "verses",
    workspace: "people",
    label: "Verses",
    path: "/verses",
    title: "Verses",
    description: "Communities. Platform containment only — an owner's internal authority is not reachable from here.",
    actions: ["view_verse_envelope"],
  },

  // ── Product ──────────────────────────────────────────────────────────────
  {
    id: "bug-reports",
    workspace: "product",
    label: "Bug Reports",
    path: "/bug-reports",
    title: "Bug Reports",
    description: "Defects reported from inside the product.",
    actions: ["review_bug_reports"],
    detailPaths: ["/bug-reports/"],
  },
  {
    id: "feedback",
    workspace: "product",
    label: "Feedback",
    path: "/feedback",
    title: "Feedback",
    description: "What people say about Rora, unprompted.",
    actions: ["review_feedback"],
    detailPaths: ["/feedback/"],
  },
  {
    id: "transparency",
    workspace: "product",
    label: "Transparency",
    path: "/transparency",
    title: "Transparency Report",
    description: "Aggregate moderation numbers for a period, for publication.",
    actions: ["generate_transparency_report"],
  },

  // ── Platform ─────────────────────────────────────────────────────────────
  {
    id: "growth",
    workspace: "platform",
    label: "Growth",
    path: "/growth",
    title: "Platform Growth",
    description: "Who signed up, who is actually using Rora, how many Verses exist — day by day, week by week, month by month.",
    actions: ["view_platform_growth"],
  },
  {
    id: "audience",
    workspace: "platform",
    label: "Audience",
    path: "/audience",
    title: "Platform Audience",
    description: "Daily signups, returning and inactive accounts, the running total and the age distribution.",
    actions: ["view_platform_audience"],
  },
  {
    id: "readiness",
    workspace: "platform",
    label: "Platform Readiness",
    path: "/readiness",
    title: "Platform Readiness",
    description: "Whether the platform's protections, dependencies and schema are in the state they should be.",
    actions: ["view_platform_health"],
  },
  {
    id: "uptime",
    workspace: "platform",
    label: "Uptime",
    path: "/uptime",
    title: "Uptime",
    description: "Checked from outside every minute: state per target, uptime over 24 h, 7 d and 30 d, response times and incidents.",
    actions: ["view_platform_health"],
  },
  {
    id: "observability",
    workspace: "platform",
    label: "Health & Systems",
    path: "/control-plane/systems",
    title: "Health & Systems",
    description: "Durable evidence about each system: health, observations, anomalies and the observer's advisory output.",
    actions: ["view_control_plane"],
    // The recon found seven of these eight had no navigation entry: they lived
    // behind an in-page sub-nav and the rail said nothing about them.
    children: [
      { id: "obs-systems", label: "Systems & Health", path: "/control-plane/systems", title: "Systems & Health", description: "Per-system health, freshness and coverage." },
      { id: "obs-observer", label: "Observer", path: "/control-plane/observer", title: "Observer", description: "The observer's own liveness and what it last looked at." },
      { id: "obs-observations", label: "Observations", path: "/control-plane/observations", title: "Observations", description: "Individual measurements with their source and thresholds." },
      { id: "obs-anomalies", label: "Anomalies", path: "/control-plane/anomalies", title: "Anomalies", description: "Measurements outside their expected band.", detailPaths: ["/control-plane/anomalies/"] },
      { id: "obs-analyses", label: "Analyses", path: "/control-plane/analyses", title: "Analyses", description: "What the observer concluded from a set of observations." },
      { id: "obs-reports", label: "Reports", path: "/control-plane/reports", title: "Observer Reports", description: "Periodic written summaries." },
      { id: "obs-recommendations", label: "Recommendations", path: "/control-plane/recommendations", title: "Recommendations", description: "Advisory only. Approving one records judgement; it does not run anything." },
    ],
    // `/control-plane/health` and `/control-plane/systems` were two routes and
    // two sub-nav chips calling the same endpoint and rendering the same
    // component with the same props.
    legacyPaths: ["/control-plane/health"],
  },
  {
    id: "incidents",
    workspace: "platform",
    label: "Incidents",
    path: "/incidents",
    title: "Incidents",
    description: "Open and closed platform incidents, and the escalation ladder.",
    actions: ["view_platform_incidents"],
  },
  {
    id: "automation",
    workspace: "platform",
    label: "Automation",
    path: "/automation",
    title: "Automation",
    description: "Policies that act without a person, what they are armed to do, and how to halt them.",
    actions: ["view_automation_policies"],
  },
  {
    id: "operations",
    workspace: "platform",
    label: "Operations & Runs",
    path: "/operations",
    title: "Operations & Runs",
    description: "The operation catalog, what each one requires, and the history of what has been run.",
    actions: ["view_control_plane"],
    children: [
      { id: "ops-console", label: "Run an operation", path: "/operations", title: "Operations & Runs", description: "The catalog, filtered to what you can run, with open runs needing reconciliation." },
      { id: "ops-catalog", label: "Registry & contracts", path: "/operations/registry", title: "Operation Registry", description: "The complete catalog with availability, risk and requirements, the system registry, and the Verse boundary." },
      { id: "ops-runs", label: "Run history", path: "/operations/runs", title: "Run History", description: "Every run, with its lifecycle state and its effect state kept separate.", detailPaths: ["/operations/runs/"] },
    ],
    // Control Plane and Operations were two sidebar entries onto the same
    // 44-operation catalog, rendered by copy-pasted code in both files.
    legacyPaths: ["/control-plane"],
  },
  {
    id: "intelligence",
    workspace: "platform",
    label: "Intelligence",
    path: "/control-plane/intelligence/economics",
    title: "Intelligence",
    description: "Model spend, reliability, routing and the accounting floor.",
    actions: ["view_intelligence_economics"],
    children: [
      { id: "int-economics", label: "Economics", path: "/control-plane/intelligence/economics", title: "Intelligence Economics", description: "Spend by workload and model, with the accounting floor stated." },
      { id: "int-reliability", label: "Reliability", path: "/control-plane/intelligence/reliability", title: "Intelligence Reliability", description: "Attempt outcomes and latency percentiles." },
      { id: "int-routing", label: "Routing", path: "/control-plane/intelligence/routing", title: "Intelligence Routing", description: "Which provider and model each workload resolves to, and why." },
      { id: "int-health", label: "Provider health", path: "/control-plane/intelligence/health", title: "Intelligence Provider Health", description: "Per-provider availability and the halt switch." },
      { id: "int-accounting", label: "Accounting", path: "/control-plane/intelligence/accounting", title: "Intelligence Accounting", description: "Unpriced and indeterminate attempts — why a total is a floor." },
    ],
  },
  {
    id: "support-services",
    workspace: "platform",
    label: "Support Services",
    path: "/support-services",
    title: "Support Services",
    description: "Services offered to Verses, their policy, and which Verses are bound.",
    actions: ["view_support_services"],
  },
  {
    id: "audit",
    workspace: "platform",
    label: "Audit Log",
    path: "/audit",
    title: "Audit Log",
    // Deliberately platform-wide rather than an account tool: it records every
    // privileged action, not only account administration.
    description: "Every privileged action recorded on the platform, within the scope your tier may read.",
    actions: ["view_own_audit", "view_mod_audit", "view_full_audit"],
  },

  // ── Administration ───────────────────────────────────────────────────────
  {
    id: "accounts",
    workspace: "administration",
    label: "Staff Accounts",
    path: "/accounts",
    // Named apart from "Users" on purpose: these are operators, not the people
    // the platform serves, and conflating them is how a promotion gets treated
    // like a profile edit.
    title: "Staff Accounts",
    description: "Moderator, admin and root accounts. Promotion, revocation and credentials.",
    actions: ["manage_mods", "manage_admins"],
  },
  {
    id: "reservations",
    workspace: "administration",
    label: "Reservations",
    path: "/reservations",
    title: "Username Reservations",
    description: "Reserved usernames, claim state and the outbound invitation blasts.",
    actions: ["view_username_reservations", "execute_username_confirmation_blast", "execute_username_reopen_blast"],
  },
  {
    id: "backer-codes",
    workspace: "administration",
    label: "Backer Codes",
    path: "/backer-codes",
    title: "Backer Codes",
    description: "Code batches, redemption state and manual badge grants.",
    actions: ["view_backer_fulfillment", "generate_backer_code_batch", "grant_backer_badge_manual"],
  },
  {
    id: "policy",
    workspace: "administration",
    label: "Platform Policy",
    path: "/policy",
    title: "Platform Policy",
    description: "The moderation policy in force, its version history, and how a new version is created and activated.",
    actions: ["adjust_policy_thresholds", "create_policy_version", "activate_policy"],
  },
  {
    id: "system",
    workspace: "administration",
    label: "System Controls",
    path: "/system",
    title: "System Controls",
    description: "Signup mode, waitlist, backer claim mode and the outbound mail sender.",
    actions: ["configure_signup_mode", "configure_waitlist_url", "configure_backer_claim_mode", "configure_email_sender_mode"],
  },
  {
    id: "emergency",
    workspace: "administration",
    label: "Emergency Controls",
    path: "/emergency",
    title: "Emergency Controls",
    description: "The platform-wide switches. The last of four levels, never automatable.",
    actions: ["platform_kill_switch"],
    marker: "danger",
  },
  {
    id: "settings",
    workspace: "administration",
    label: "Settings",
    path: "/settings",
    title: "Settings",
    description: "Your own portal appearance and session.",
    actions: [],
  },
];

/** Flatten every destination and child into one addressable list. */
export const ALL_ENTRIES = DESTINATIONS.flatMap((destination) => [
  { ...destination, isChild: false },
  ...(destination.children || []).map((child) => ({
    ...child,
    workspace: destination.workspace,
    actions: child.actions || destination.actions,
    parentId: destination.id,
    parentLabel: destination.label,
    parentPath: destination.path,
    isChild: true,
  })),
]);

/**
 * Ids are the stable handle for an entry; paths are not unique.
 *
 * A destination and its first child deliberately share a path — "Health &
 * Systems" is `/control-plane/systems`, and so is the "Systems & Health"
 * sub-view inside it. Anything keying on `path` will collide; key on `id`.
 * This is asserted in development so the collision is caught where it is
 * introduced rather than as a stale row in a list somewhere.
 */
if (import.meta.env?.DEV) {
  const ids = ALL_ENTRIES.map((entry) => entry.id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) {
    throw new Error(`destinations.js: duplicate entry ids ${[...new Set(duplicates)].join(", ")}`);
  }
}

/** Every legacy path that must keep resolving, mapped to its canonical target. */
export const LEGACY_REDIRECTS = DESTINATIONS.flatMap((destination) =>
  (destination.legacyPaths || []).map((from) => ({ from, to: destination.path })));

/**
 * Which entry a pathname belongs to.
 *
 * Longest path first, so `/operations/runs` resolves to the run-history child
 * rather than to its parent, and `detailPaths` attach a detail screen to the
 * list it came from — that is what lets a heading say "Review Queue → this
 * item" instead of naming the whole section.
 */
const MATCH_ORDER = [...ALL_ENTRIES].sort((left, right) => right.path.length - left.path.length);

export function findEntry(pathname) {
  const clean = String(pathname || "").replace(/\/+$/, "") || "/";

  for (const entry of MATCH_ORDER) {
    if (clean === entry.path) return { entry, isDetail: false };
  }
  for (const entry of MATCH_ORDER) {
    for (const prefix of entry.detailPaths || []) {
      if (clean.startsWith(prefix)) return { entry, isDetail: true };
    }
  }
  for (const entry of MATCH_ORDER) {
    if (entry.path !== "/" && clean.startsWith(`${entry.path}/`)) return { entry, isDetail: true };
  }
  return { entry: null, isDetail: false };
}

export function workspaceFor(pathname) {
  return findEntry(pathname).entry?.workspace || null;
}

/** The workspaces and destinations this operator may actually reach. */
export function visibleNavigation(hasAnyAction) {
  const permitted = (entry) => !entry.actions?.length || hasAnyAction(entry.actions);

  return WORKSPACES.map((workspace) => {
    const destinations = DESTINATIONS
      .filter((destination) => destination.workspace === workspace.id && permitted(destination))
      .map((destination) => ({
        ...destination,
        children: (destination.children || []).filter((child) => permitted({ ...child, actions: child.actions || destination.actions })),
      }));
    return { ...workspace, destinations };
  }).filter((workspace) => workspace.destinations.length);
}
