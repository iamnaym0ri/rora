import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REPORT_SUBJECT_TYPES, REPORT_REASONS } from "../moderation/reportCatalog.js";
import { HARD_POLICY_REASONS } from '../../../../backend-logic/moderationArch/shared/contracts.js';

/**
 * The user controls that decide whether this app can be submitted at all.
 *
 * Apple's Guideline 1.2 and Google Play's UGC policy both require reporting
 * content, reporting an account and blocking an account, reachable inside the
 * app. Play separately requires a public web page where someone can request
 * account deletion without reinstalling the app, and a public child safety
 * standards page for anything in the Social category.
 *
 * Every one of those is satisfied by something existing in a particular place
 * — a route outside the auth wrapper, a subject type the backend accepts, a
 * button wired to a real handler. This checks the places, because the failure
 * mode is not a crash: it is a page that quietly went behind a login, or a
 * report button whose subject type the API rejects with a 400 that looks to
 * the person exactly like a report that was filed.
 *
 * Source-text assertions where they are source-text facts, and said so. They
 * are not a substitute for the browser proof in the Phase 7 report; they are
 * what stops a later edit removing the thing that proof was about.
 *
 * Run: node --test src/main/contracts/storeControls.test.mjs
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const routes = read("../../main.jsx");
const auth = read("../../Auth.jsx");
const feed = read("../feed/JoinedVerseMediaTile.jsx");
const reportSchema = read("../../../../backend-logic/roraArch/schemas/reportSchema.js");

test("every subject type the client can report is one the API accepts", () => {
  // A subject type the schema does not list is rejected with a 400, and the
  // modal has no way to tell that apart from a network failure.
  for (const subjectType of Object.values(REPORT_SUBJECT_TYPES)) {
    assert.ok(
      new RegExp(`"${subjectType}"`).test(reportSchema),
      `reportSchema does not accept ${subjectType}`,
    );
  }
});

test("the reporter's Verse subaccount survives validation", () => {
  // `validate()` replaces req.body with the parsed result, so a field the
  // schema does not declare is silently dropped — which is how
  // content_reports.reporter_subaccount_id came to be always null.
  assert.match(reportSchema, /subaccount_id/, "the schema must declare the field the controller reads");
});

test("content can be reported, not only the person who posted it", () => {
  assert.match(feed, /postReportSubject\(packet, viewerUserId\)/, "a Main post must use the canonical report target");
  assert.match(feed, /REPORT_SUBJECT_TYPES\.COMMENT/, "a Main comment must be reportable");
  assert.match(feed, /aria-label="Report post"/);
  // Reporting your own post is not a control, it is a confusing button.
  assert.match(feed, /canReportPost/);
});

test("the report vocabulary keeps a child-safety reason, and it escalates", () => {
  const csam = REPORT_REASONS.find((reason) => reason.code === "csam");
  assert.ok(csam, "the child safety reason is required by Play's CSAE policy");
  // Urgency is server policy, not a client-supplied report flag.
  assert.equal(HARD_POLICY_REASONS.has(csam.code), true, "it must not wait on a report threshold");
  const reporting = read('../../../../backend-logic/moderationArch/moderation/reportingService.js');
  assert.match(reporting, /if \(HARD_POLICY_REASONS\.has\(reasonCode\)\) \{\s*autoActioned = await escalateToQuarantine/);
});

test("the two pages both stores require are public routes", () => {
  for (const path of ["/delete-account", "/child-safety"]) {
    const route = new RegExp(`path='${path}' element=\\{<\\w+ />\\}`);
    assert.match(routes, route, `${path} must be routed`);
    // Outside <Protect>: the people who need these most are signed out.
    assert.ok(
      !new RegExp(`path='${path}' element=\\{<Protect>`).test(routes),
      `${path} must not require an account`,
    );
  }
});

test("the gates let someone reach those pages mid-deletion or mid-policy-change", () => {
  assert.match(auth, /delete-account/, "the deletion page must be exempt from the account gates");
  assert.match(auth, /child-safety/, "the child safety page must be exempt from the account gates");
});

test("the deletion page offers a route that does not send you back to the app", () => {
  const page = read("../../pages/DeleteAccount.jsx");
  // Play: the web resource must let someone request deletion "without sending
  // the user back to the app and requiring them to re-download it".
  assert.match(page, /mailto:/, "there must be a request route for someone who cannot sign in");
  assert.match(page, /will not be asked to reinstall/);
  // And it must name the app or the developer as the store listing does.
  assert.match(page, /Joshua Nyamori/);
  assert.match(page, /Rora/);
});

test("the child safety page prohibits CSAE by name and points at an in-app report", () => {
  const page = read("../../pages/ChildSafety.jsx");
  assert.match(page, /child sexual abuse/i);
  assert.match(page, /prohibited on Rora without exception/);
  assert.match(page, /report action/, "Play requires an in-app mechanism, named on the page");
  assert.match(page, /report\.cybertip\.org/, "the NCMEC route must be given, not implied");
  // Owner, 10 Nov 2026: honest about who files. Ships with the automated reporter's switch-on (coord/ncmec-api).
  assert.match(page, /matches known child sexual abuse material is reported to NCMEC automatically; other confirmed material is reported by a designated person/);
  // It must not claim an appointed contact or a filed certification that
  // nobody has made. Those are owner decisions, recorded in the Phase 7 report.
  assert.ok(!/Child Safety Officer|designated contact is/i.test(page),
    "the page must not invent an appointed child safety contact");
});
