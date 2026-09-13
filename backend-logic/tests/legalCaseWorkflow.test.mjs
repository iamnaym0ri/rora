import { expect, test, vi } from "vitest";
// Isolated private stores, with the real operator-only persistence boundary.
import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { intakeCase, qualifyRemoval, responseDraft, closeCase, dueCases, setRightsDeadline, appendCaseSnapshot, readCaseSnapshots } from "../shared/legalCaseWorkflow.js";

test("synthetic inbox-to-closure drill preserves receipt, routing, reference, removal and captured replies", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "rora-case-drill-"));
  const transport = { send: vi.fn(async draft => ({ ref: `captured:${draft.reference}`, state: "captured_only" })) };
  try {
    let item = intakeCase({ category: "intimate_image", receivedAt: "2026-09-04T23:30:00Z", messageRef: "synthetic:mail-1", contactRef: "synthetic:reporter-1" }, new Date("2026-09-05T10:00:00Z"));
    await appendCaseSnapshot(directory, item);
    const receipt = responseDraft(item, "receipt");
    expect(receipt.state).toBe("draft_not_sent"); await transport.send(receipt);
    item = qualifyRemoval(item, { validReceivedAt: item.receivedAt, decisionRef: "synthetic:validation-1" }, new Date("2026-09-05T11:00:00Z"));
    expect(item.deadline).toBe("2026-09-06T23:30:00.000Z"); // weekend, receipt not review time
    expect(() => qualifyRemoval(item, { validReceivedAt: "2026-09-05T10:00:00Z", decisionRef: "synthetic:late-review" }, new Date("2026-09-05T11:00:00Z"))).toThrow(/extended/);
    expect(() => closeCase(item, { outcomeRef: "synthetic:done", responseRef: "synthetic:reply", reviewAt: "2026-10-01T00:00:00Z" }, new Date("2026-09-06T10:00:00Z"))).toThrow(/evidence/);
    const outcome = await transport.send(responseDraft(item, "outcome"));
    item = closeCase(item, { outcomeRef: "synthetic:action-1", responseRef: outcome.ref, removalRef: "synthetic:all-controlled-paths", copiesRef: "synthetic:known-copy-check", minimizationRef:"synthetic:minimized", preservationRef:"synthetic:hold-reviewed", reviewAt: "2026-10-01T00:00:00Z" }, new Date("2026-09-06T10:00:00Z"));
    await appendCaseSnapshot(directory, item);
    expect(item.overdueAtClosure).toBe(false); expect(item.responder).toBe("naym0ri");
    expect(transport.send).toHaveBeenCalledTimes(2);
    const log = await readCaseSnapshots(directory);
    expect(log).toHaveLength(1); expect(log[0].reference).toBe(item.reference); expect(log[0].contactRef).toBeUndefined();
    expect((await stat(path.join(directory, "cases.jsonl"))).mode & 0o077).toBe(0);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
test("incomplete/underage cases remain actionable and missing/overdue deadlines are visible", () => {
  const item = intakeCase({ category: "underage", receivedAt: "2026-09-05T10:00:00Z", messageRef: "synthetic:mail", contactRef: "synthetic:contact" });
  expect(dueCases([item])[0].needsDeadlineReview).toBe(true);
  const privacy = { ...item, category: "privacy" };
  const scheduled = setRightsDeadline(privacy, { deadline: "2026-10-05T10:00:00Z", basisRef: "synthetic:applicable-rule-review" });
  expect(dueCases([scheduled], new Date("2026-10-06T00:00:00Z"))[0].overdue).toBe(true);
});
test('case snapshots do not duplicate deadlines and closed-case retention reviews remain visible', () => {
  const item = intakeCase({ category: 'privacy', receivedAt: '2026-09-01T00:00:00Z', messageRef: 'synthetic:mail', contactRef: 'synthetic:contact' });
  const closed = closeCase(item, { outcomeRef: 'synthetic:done', responseRef: 'synthetic:reply', minimizationRef: 'synthetic:minimized', preservationRef: 'synthetic:preservation-reviewed', reviewAt: '2026-09-03T00:00:00Z' }, new Date('2026-09-02T00:00:00Z'));
  expect(dueCases([item, closed], new Date('2026-09-04T00:00:00Z'))).toEqual([expect.objectContaining({ reference: item.reference, needsDeadlineReview: false, overdue: false, reviewDue: true })]);
});

test("an underage report requires assessment; confirmed cases restrict and distinct child handling precedes closure", async () => {
  const { applyUnderageFinding, closeReviewedUnderageAccount } = await import("../shared/legalCaseWorkflow.js");
  const item = intakeCase({ category: "underage", receivedAt: "2026-09-05T10:00:00Z", messageRef: "synthetic:report", contactRef: "synthetic:reporter" });
  const authority = { holdAccount: vi.fn(async () => "11111111-1111-4111-8111-111111111111"), closeAccount: vi.fn(async () => 17) };
  const review = { finding: "inconclusive", userId: 42, evidenceRef: "synthetic:assessed-information", assessmentRef: "synthetic:decision", nextReviewAt: "2027-01-01T00:00:00Z" };
  const investigated = await applyUnderageFinding(item, review, authority);
  expect(authority.holdAccount).not.toHaveBeenCalled();
  await expect(closeReviewedUnderageAccount(investigated, {}, authority)).rejects.toThrow(/reviewed/);
  const confirmed = await applyUnderageFinding(investigated, { ...review, finding: "confirmed_under_13" }, authority);
  expect(authority.holdAccount).toHaveBeenCalledWith(42, "confirmed_under_13");
  expect(confirmed.childHandling).toBe("prompt_child_privacy_and_local_law_review");
  await expect(closeReviewedUnderageAccount(confirmed, {}, authority)).rejects.toThrow(/reference/);
  const queued = await closeReviewedUnderageAccount(confirmed, { localRequirementsRef: "synthetic:coppa-local-review", preservationRef: "synthetic:limited-hold-check", noticeReviewRef: "synthetic:correction-and-notice" }, authority);
  expect(queued.status).toBe("enforcement_pending"); expect(queued.closureRequestId).toBe(17);
  authority.holdAccount.mockRejectedValueOnce(new Error("store unavailable"));
  await expect(applyUnderageFinding(item, { ...review, finding: "confirmed_under_16" }, authority)).rejects.toThrow("store unavailable");
});

test('assessed closed privacy index is minimized, expires without a hold, and a concurrent writer is retried', async () => {
  const {pruneClosedCaseSnapshots,reopenPrivacyCase}=await import('../shared/legalCaseWorkflow.js');
  const {mkdir,rmdir}=await import('node:fs/promises');
  const directory=await mkdtemp(path.join(os.tmpdir(),'rora-private-index-'));
  try{
    const now=new Date('2026-01-01T00:00:00Z');
    const item=intakeCase({category:'privacy',receivedAt:now.toISOString(),messageRef:'synthetic:private-message',contactRef:'synthetic:private-contact'},now);
    await appendCaseSnapshot(directory,item);
    const closed=closeCase(item,{outcomeRef:'synthetic:outcome',responseRef:'synthetic:response',minimizationRef:'synthetic:removed-correspondence',preservationRef:'synthetic:preservation-assessed'},now);
    await appendCaseSnapshot(directory,closed);
    const snapshots=await readCaseSnapshots(directory);expect(snapshots).toHaveLength(1);expect(snapshots[0].messageRef).toBeUndefined();expect(snapshots[0].contactRef).toBeUndefined();
    expect(()=>reopenPrivacyCase(closed,{messageRef:'synthetic:new',contactRef:'synthetic:new'},now)).toThrow(/reference/);
    await appendCaseSnapshot(directory,{...closed,hold:{reference:'synthetic:actual-duty',until:'2027-01-01T00:00:00Z',reviewAt:'2026-04-01T00:00:00Z'}});
    expect((await pruneClosedCaseSnapshots(directory,new Date('2026-05-01T00:00:00Z'))).removedIndexes).toBe(0);
    await appendCaseSnapshot(directory,closed);
    await mkdir(path.join(directory,'.case-index-lock'));
    await expect(pruneClosedCaseSnapshots(directory,new Date('2026-05-01T00:00:00Z'))).rejects.toMatchObject({code:'EEXIST'});
    await rmdir(path.join(directory,'.case-index-lock'));
    expect((await pruneClosedCaseSnapshots(directory,new Date('2026-05-01T00:00:00Z'))).removedIndexes).toBe(1);
    expect((await pruneClosedCaseSnapshots(directory,new Date('2026-05-01T00:00:00Z'))).removedIndexes).toBe(0);
  }finally{await rm(directory,{recursive:true,force:true});}
});
