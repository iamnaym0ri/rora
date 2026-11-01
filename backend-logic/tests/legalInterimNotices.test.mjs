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
    expect(notice.appliesTo).toEqual([catalog.current.privacy, catalog.upcoming.privacy]);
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
});
