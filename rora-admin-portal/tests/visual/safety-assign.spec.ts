import { expect, test } from "@playwright/test";
import { ACTIONS, buildSession, gotoPortal, installPortalMock } from "./helpers";

// A root operator assigns an open child-safety case to themselves from the
// Safety screen. The Assign button must send the assign request.
test("root assigns an open safety case to themselves", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(new URL(request.url()).pathname.replace(/^\/p\/[^/]+/, ""));
  });
  const caseRow = {
    case_reference: "RORA-fixture-case", subject_type: "post", subject_id: "1", state: "open",
    external_report_status: "not_reported", assigned_to: null, opened_at: "2026-09-28T12:00:00.000Z",
    assessment_ref: "automated:fixture", resolved_at: null,
  };
  await installPortalMock(page, {
    session: buildSession("root", [...ACTIONS.root, "view_child_safety_cases", "assign_child_safety_case", "resolve_child_safety_case"], { id: "root-account-id", username: "root_operator" }),
    customHandlers: [({ path, request }) => {
      if (path === "/safety/cases" && request.method() === "GET") return { status: 200, body: { cases: [caseRow] } };
      if (path === "/safety/operators") return { status: 200, body: { operators: [{ id: "root-account-id", username: "root_operator", tier: "root" }] } };
      if (path === "/safety/cases/RORA-fixture-case" && request.method() === "GET") return { status: 200, body: { case: caseRow, ...caseRow, evidenceHolds: [] } };
      if (path === "/safety/cases/RORA-fixture-case/assign") return { status: 200, body: { assignedTo: "root-account-id" } };
      return undefined;
    }],
  });
  await gotoPortal(page, "/safety");
  await page.getByRole("row", { name: /RORA-fixture-case/ }).getByRole("button", { name: "Open" }).click();
  await page.getByLabel("Assign to").selectOption("root-account-id");
  await page.getByRole("button", { name: "Assign" }).click();
  await expect.poll(() => posts).toContain("/safety/cases/RORA-fixture-case/assign");
});
