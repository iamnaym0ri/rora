// PLATFORM-SWEEP release 2.2 (PS-OPS-INFRA-036, LEGAL-SLIP-1): the legal catalog's interim notices. A notice is
// shown with each document it lists (rora-frontend CurrentPolicy.jsx) and is never a new version: no document id,
// hash or acceptance changes. Every notice is pinned here: its id, its integrity hash, the documents it lists, and,
// for the backups notice, the facts it states against the recovery job that does the work.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const notices = Object.entries(catalog.interimNotices || {});
const sha = (paragraphs) => crypto.createHash("sha256").update(paragraphs.join("\n\n"), "utf8").digest("hex");

describe("legal interim notices", () => {
  test("each notice: key = id, a privacy or terms kind, listed documents that exist and are of that kind, no acceptance, a matching hash", () => {
    expect(notices.length).toBeGreaterThanOrEqual(3);
    for (const [key, notice] of notices) {
      expect(notice.id).toBe(key);
      expect(["privacy", "terms"]).toContain(notice.kind);
      expect(notice.acceptance).toBe("none");
      expect(Array.isArray(notice.paragraphs) && notice.paragraphs.length > 0).toBe(true);
      expect(notice.sha256).toBe(sha(notice.paragraphs));
      for (const id of notice.appliesTo) {
        expect(catalog.documents[id], `${key} lists ${id}`).toBeTruthy();
        expect(id.startsWith(`${notice.kind}:`)).toBe(true);
      }
    }
  });

  test("a changed paragraph no longer matches its hash (the check works both ways)", () => {
    const [, notice] = notices.find(([key]) => key === "backups-interim");
    expect(sha([...notice.paragraphs.slice(0, -1), `${notice.paragraphs.at(-1)} `])).not.toBe(notice.sha256);
  });

  test("the earlier notices still retire when the 2 December policy takes effect (they list only the current policy)", () => {
    for (const key of ["safety-checks-interim", "release-2-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
  });

  test("LEGAL-SLIP-1: the backups notice lists the current policy AND the 2 December policy, so it corrects v2 without a new version", () => {
    const notice = catalog.interimNotices["backups-interim"];
    // Round 2.2.6 S-07: r10 is listed, and r9 stays listed. Release 2.2.13: r11 (the 2 December policy now) is listed
    // too, and r10 stays listed: the served notice row points at r10 until the owner's grant step L11 repoints it to r11
    // (r9, r10 and r11 are the same policy apart from the deletion and NCMEC-report corrections). Release 2.2.16: r12
    // (the 2 December policy now; r11 plus the owner-approved provider sign-up correction) is listed after r11, which
    // stays listed until the owner's grant step L12 repoints the served notice row to r12. Releases 2.2.17a and 2.2.19
    // added r13 and r14 the same way. Release 2.2.19g: r15 (r14 with AI-assisted Verse setup moved to Anthropic) is the
    // 2 December policy now and is listed after r14, which stays listed (step L15 repoints the served notice row).
    expect(notice.appliesTo).toEqual([catalog.current.privacy, "privacy:2026-10-31.r9:9540fa379d3d13ba", "privacy:2026-11-07.r10:d9d31006a4682a3d", "privacy:2026-11-10.r11:d28d9ff3fd6170fe", "privacy:2026-11-12.r12:f93cf4653bf70133", "privacy:2026-11-13.r13:8ab24fac9a24518a", "privacy:2026-11-14.r14:6ce9a23332a3b49e", "privacy:2026-11-16.r15:4bb7f029bb1569cf", "privacy:2026-11-19.r16:852be77135ca3afa", "privacy:2026-11-21.r17:1f7635730ad0538c", "privacy:2026-11-22.r18:16df9baed99b52cd", "privacy:2026-11-24.r19:4dc0b774ac8195d3", catalog.upcoming.privacy]);
    expect(notice.paragraphs.at(-1)).toMatch(/corrects the updated Privacy Policy that takes effect on 2 December 2026/);
    // The v2 sentences it corrects are still the noticed text (unchanged document and hash).
    const v2 = JSON.stringify(catalog.documents[catalog.upcoming.privacy]);
    expect(v2).toContain("We keep at most one copy for each of the last seven days");
    expect(v2).toContain("OVH provides the rented server that runs Rora's database and file storage and holds the daily recovery copies.");
  });

  test("the backups notice states what the recovery job does: sealed on the server to a key it does not hold, copied off-host, 7 days local", () => {
    const text = catalog.interimNotices["backups-interim"].paragraphs.join(" ");
    const job = read("infra/vps/recovery-backup.py");
    const example = JSON.parse(read("infra/vps/recovery-backup.config.example.json"));
    const runbook = read("infra/vps/recovery-runbook.md");
    expect(example.keepDaily).toBe(7);
    expect(text).toMatch(/kept at Cloudflare for about seven days/);
    expect(runbook).toMatch(/The VPS holds only that public certificate\. It cannot decrypt its own points\./);
    expect(text).toMatch(/encrypted before it leaves our server, to a recovery key that neither that server nor Cloudflare holds/);
    expect(job).toMatch(/'rclone', '--config'/);
    expect(runbook).toMatch(/Cloudflare R2/);
    expect(runbook).toMatch(/The VPS never deletes off-host objects\./);
    expect(text).toMatch(/deleted automatically about seven days after they are made, like the copies on the database server/);
    expect(text).not.toMatch(/30 days/);
    // The off-site retention the grant sets (lifecycle) is the one the runbook states.
    expect(runbook).toMatch(/lifecycle rule: delete objects 7 days after upload/);
  });

  test("round 2.2.6 S-07: the deletion notice corrects only the current policy (r10 carries the correction) and states what the code does", () => {
    const notice = catalog.interimNotices["deletion-interim"];
    expect(notice.appliesTo).toEqual([catalog.current.privacy]);
    // The sentence it corrects is in the current document, whose bytes stay as served.
    expect(catalog.documents[catalog.current.privacy].contentText).toContain("You can request account deletion by contacting us (beta: manual processing).");
    const text = notice.paragraphs.join(" ");
    expect(text).toMatch(/erased automatically, within 30 days, and the operator is alerted to verify the completed erasure/);
    expect(text).toMatch(/corrects the statement in this policy that deletion is processed manually/);
    const scheduler = read("backend-logic/roraArch/services/accountLifecycleScheduler.js");
    const verification = read("backend-logic/roraArch/services/accountDeletionVerification.js");
    expect(scheduler).toMatch(/export const REVIEW_PENDING = "deletion_review_pending"|export const REVIEW_PENDING = 'deletion_review_pending'/);
    expect(verification).toMatch(/alerted_at/);
  });

  test("round 2.2.6 S-09: the Cloudflare notice lists the current and 2 December policies and states what the notice intake does", () => {
    const notice = catalog.interimNotices["cloudflare-edge-check"];
    expect(notice.appliesTo).toEqual([catalog.current.privacy, "privacy:2026-10-31.r9:9540fa379d3d13ba", "privacy:2026-11-07.r10:d9d31006a4682a3d", "privacy:2026-11-10.r11:d28d9ff3fd6170fe", "privacy:2026-11-12.r12:f93cf4653bf70133", "privacy:2026-11-13.r13:8ab24fac9a24518a", "privacy:2026-11-14.r14:6ce9a23332a3b49e", "privacy:2026-11-16.r15:4bb7f029bb1569cf", "privacy:2026-11-19.r16:852be77135ca3afa", "privacy:2026-11-21.r17:1f7635730ad0538c", "privacy:2026-11-22.r18:16df9baed99b52cd", "privacy:2026-11-24.r19:4dc0b774ac8195d3", catalog.upcoming.privacy]);
    const text = notice.paragraphs.join(" ");
    const intake = read("backend-logic/mediaArch/knownContent/cloudflareNotice.js");
    // "we stop serving the file and ask Cloudflare to remove its copies": the withhold, then the CDN purge.
    expect(text).toMatch(/we stop serving the file and ask Cloudflare to remove its copies/);
    // PS-SAFE-API-756: the withhold happens inside the intake's one serialized step (migration 45 begin calls
    // withhold_media_object_v1), still before the CDN purge and everything else.
    const sql = read("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql");
    expect(sql).toMatch(/v_withhold := public\.withhold_media_object_v1\(p_bucket, p_key, NULL, p_actor\);/);
    expect(intake.indexOf('db.rpc("begin_cloudflare_notice_v1"')).toBeGreaterThan(0);
    expect(intake.indexOf("dispatchInvalidation()")).toBeGreaterThan(intake.indexOf('db.rpc("begin_cloudflare_notice_v1"'));
    // "in the same way as a match found at upload": the same match handler; the file was public.
    expect(text).toMatch(/in the same way as a match found at upload/);
    expect(intake).toMatch(/createMatchHandler\(/);
    expect(intake).toMatch(/publiclyAvailable: true/);
    expect(text).toMatch(/a file found this way was already public before Cloudflare's report/);
    // No PhotoDNA wording is active: it is staged for the switch-on runbook only.
    expect(JSON.stringify(catalog.interimNotices)).not.toMatch(/PhotoDNA/);
  });
});
