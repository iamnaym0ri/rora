// REFINEMENT List 01 S6 (coordinator #2436, 21 Nov 2026; release 2.2.19q): the legal texts match GIPHY-direct GIFs.
// Privacy Policy r17 is r16 with exactly the two sentences that said GIPHY doesn't receive your IP address corrected
// and ONE appended changelog line. Like r10-r16 it keeps the 2 December 2026 effective date, asks for no acceptance and
// sends no notice (step L17 repoints the record). The interim notices provider-gifs-privacy and provider-gifs-terms are
// revised as notices (no document id, hash, acceptance or date change). This pins all of it mechanically, pins each new
// claim to the code that makes it true, and greps every text in force or upcoming for the old claims.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = JSON.parse(read("docs/reports/release-2219q-2026-11-21/legal/r17-wording.json"));
const noticeWording = JSON.parse(read("docs/reports/release-2219q-2026-11-21/legal/gif-notices-wording.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R16 = { id: "privacy:2026-11-19.r16:852be77135ca3afa", sha256: "852be77135ca3afa6bb444613f61e2c66a97c165e568d828d1fae2261b8f5df4" };
const R17 = "privacy:2026-11-21.r17:1f7635730ad0538c";
const T11 = "terms:2026-11-14.r11:b2559880b4ee2b0c";
const IN_FORCE = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;
const bodyOf = (id) => sectionsOf(id).filter((s) => s.id !== "changes").flatMap((s) => s.paragraphs || []).join(" ");

// The coordinator's wording (#2436), verbatim.
const P4_AFTER = "GIF search runs through Rora's server, which sends GIPHY your search words. The GIFs you browse in the picker and GIFs sent in direct messages load straight from GIPHY's servers, so GIPHY receives your device's IP address and standard request details, under its own privacy policy.";
const P8_AFTER = "• GIPHY provides GIF search and the GIFs themselves, under its API terms; GIFs in the picker and in direct messages load from GIPHY's servers.";
const NOTICE_P1 = "GIFs you send in direct messages from the built-in GIPHY picker are shown directly from GIPHY's servers, and Rora doesn't store them; when one is shown, or while you browse the picker, GIPHY receives your device's IP address and standard request details, under GIPHY's own privacy policy.";
const ANCHORS = [
  ["p4", 4, "GIF search runs through Rora's server: we send GIPHY your search words and fetch the GIFs ourselves, so GIPHY doesn't receive your IP address."],
  ["p8", 11, "• GIPHY provides GIF search, under its API terms. Rora's server sends GIPHY your search words and fetches the GIFs itself, so GIPHY doesn't receive your IP address."],
];

function expectOnly(baseId, nextId, changes, changelog) {
  const before = sectionsOf(baseId);
  const after = sectionsOf(nextId);
  expect(after.length).toBe(before.length);
  const approved = new Map(changes.map((c) => [`${c.section}:${c.index}`, c]));
  let changed = 0;
  before.forEach((section, i) => {
    const next = after[i];
    expect(next.id).toBe(section.id);
    expect(next.title).toBe(section.title);
    expect(Object.keys(next).sort()).toEqual(Object.keys(section).sort());
    if (section.id === "changes") {
      expect(next.paragraphs.slice(0, section.paragraphs.length)).toEqual(section.paragraphs);
      expect(next.paragraphs.length).toBe(section.paragraphs.length + 1);
      expect(next.paragraphs.at(-1)).toBe(changelog);
      return;
    }
    expect(next.paragraphs.length).toBe(section.paragraphs.length);
    section.paragraphs.forEach((p, j) => {
      const change = approved.get(`${section.id}:${j}`);
      if (change) {
        expect(p.split(change.sentenceBefore)).toHaveLength(2);
        expect(next.paragraphs[j]).toBe(p.replace(change.sentenceBefore, change.sentenceAfter));
        changed += 1;
      } else expect(next.paragraphs[j]).toBe(p);
    });
  });
  expect(changed).toBe(changes.length);
}

// Every text a reader sees as in force or upcoming: those documents, the catalog notices listed with them, PhotoDNA's.
function textsInForceOrUpcoming() {
  const ids = new Set([...Object.values(catalog.current), ...Object.values(catalog.upcoming)]);
  const texts = [...ids].map((id) => [id, bodyOf(id)]);
  for (const [key, notice] of Object.entries(catalog.interimNotices)) {
    if (notice.appliesTo.some((id) => ids.has(id))) texts.push([`notice:${key}`, `${notice.title} ${notice.paragraphs.join(" ")}`]);
  }
  texts.push(["notice:photodna", PHOTODNA_NOTICE.paragraphs.join(" ")]);
  texts.push(["page:UpcomingPolicy.jsx", read("rora-frontend/src/pages/legal/UpcomingPolicy.jsx")]);
  return texts;
}

describe("legal r17: r16 plus only the directed GIPHY sentences; the GIF notices revised", () => {
  test("the r16 bytes are unchanged and the documents in force are untouched", () => {
    expect(catalog.documents[R16.id].sha256).toBe(R16.sha256);
    expect(sha(catalog.documents[R16.id].contentText)).toBe(R16.sha256);
    expect(catalog.current).toEqual(IN_FORCE);
  });

  test("r17 is intact, keeps the 2 December 2026 date, and its text equals its structured content", () => {
    const doc = catalog.documents[R17];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-21.r17");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R17).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("the wording file corrects exactly the two GIPHY sentences, with the coordinator's text verbatim", () => {
    expect(wording.base).toBe(R16.id);
    expect(wording.version).toBe("2026-11-21.r17");
    expect(wording.effectiveDate).toBe("2026-12-02");
    expect(wording.changes.map((c) => [c.section, c.index, c.sentenceBefore])).toEqual(ANCHORS);
    expect(wording.changes.map((c) => c.sentenceAfter)).toEqual([P4_AFTER, P8_AFTER]);
    expect(wording.changelog).toMatch(/^21 November 2026: one change to the version of 19 November 2026, with the same 2 December 2026 effective date\./);
    expect(wording.changelog).toMatch(/Nothing else changed\.$/);
  });

  test("every section and paragraph equals r16 except the directed sentences and one appended changelog line", () => {
    expectOnly(R16.id, R17, wording.changes, wording.changelog);
    const body = bodyOf(R17);
    expect(body).toContain(P4_AFTER);
    expect(body).toContain(P8_AFTER);
    expect(body).not.toMatch(/doesn['’]t receive your IP/i);
    expect(bodyOf(T11)).not.toMatch(/GIPHY/); // the Terms stay r11
  });

  test("each claim holds in the code: search through Rora's server; picker and DM GIFs load from GIPHY; Hub GIFs kept and checked", () => {
    const proxy = read("backend-logic/roraArch/services/gifProxyService.js");
    expect(proxy).toMatch(/https:\/\/api\.giphy\.com\/v1\/\$\{type\}\/\$\{endpoint\}/); // search words go from the server
    // The server's GIPHY client sends only its own User-Agent: no user IP or header is forwarded.
    expect(proxy).toMatch(/const giphyClient = axios\.create\(\{\n\s*timeout: GIPHY_HTTP_TIMEOUT_MS,\n\s*headers: \{\n\s*"User-Agent": "RoraBackend\/1\.0",\n\s*\},\n\}\);/);
    expect(read("rora-frontend/src/main/messages/components/GifPickerModal.jsx")).toMatch(/<img src=\{gif\.previewUrl \|\| gif\.url\}/);
    const reference = read("backend-logic/roraArch/contracts/providerGifReference.js");
    expect(reference).toMatch(/media\[0-9\]\?\\\.giphy\\\.com\|i\\\.giphy\\\.com/);
    expect(read("backend-logic/roraArch/services/messagingService.js")).toMatch(/\[MAIN_PROVIDER_GIF_FIELD\]: providerGif/);
    expect(read("backend-logic/roraArch/services/lookIntoService.js")).toMatch(/providerGif,\n\s*\}\);\n\s*phase = "committed";/);
    // Channel Hub (H1) still stages picker GIFs and records their clearance.
    expect(read("backend-logic/verseArch/channelHub/attachments/attachmentService.js")).toMatch(/matchers: providerGifMatchers\(known\)/);
  });

  test("the release selects r11 terms and the successor of r17 (not activated); the catalog announces them as upcoming", () => {
    // Release 2.2.19u (List 03 part 4): restated to the successor pair (r11 terms + r18 privacy; legalR18Correction.test.mjs).
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    const R18 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";
    const T12 = "terms:2026-11-24.r13:83469c3a9122a890";
    expect(release.intendedSelection).toEqual({ terms: T12, privacy: R18 });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[T12].sha256, privacy: catalog.documents[R18].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(catalog.upcoming).toEqual({ terms: T12, privacy: R18 });
  });

  test("the notices that cover r16 also cover r17; the Terms notice and the current-only notices keep their lists; PhotoDNA covers r17", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R17)).toBe(list.indexOf(R16.id) + 1);
      // Release 2.2.19u: r18 follows r17 (legalR18Correction.test.mjs).
      // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
      expect(list.at(-1)).toBe("privacy:2026-11-24.r20:11fe6c6431bf82a6");
    }
    expect(catalog.interimNotices["provider-gifs-terms"].appliesTo.at(-1)).toBe("terms:2026-11-24.r13:83469c3a9122a890"); // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo.indexOf(R17)).toBe(PHOTODNA_NOTICE.appliesTo.indexOf(R16.id) + 1);
  });

  test("the GIF notices are revised as notices: the DM line verbatim first, then Channel Hub; hashes recomputed; no acceptance", () => {
    for (const key of ["provider-gifs-privacy", "provider-gifs-terms"]) {
      const notice = catalog.interimNotices[key];
      expect(notice.paragraphs).toEqual(noticeWording.notices[key]);
      expect(notice.paragraphs[0]).toBe(NOTICE_P1);
      expect(notice.paragraphs[1]).toMatch(/^In Channel Hub, GIFs selected from the built-in GIPHY picker still need clearance/);
      expect(notice.title).toBe("GIFs from the built-in GIPHY picker");
      expect(notice.sha256).toBe(sha(notice.paragraphs.join("\n\n")));
      expect(notice.acceptance).toBe("none");
      expect(notice.source).toMatch(/REFINEMENT List 01 S6/);
    }
  });

  test("no text in force or upcoming still says GIPHY doesn't receive the IP address, or that DM picker GIFs are stored or checked", () => {
    for (const [where, text] of textsInForceOrUpcoming()) {
      expect([where, /doesn['’]t receive your IP/i.test(text)]).toEqual([where, false]);
      expect([where, /fetch(es)? the GIFs (ourselves|itself)/i.test(text)]).toEqual([where, false]);
      expect([where, /verified picker GIFs sent in Main direct messages|Main direct messages, Look Into and Channel Hub messages whose attachments are all picker GIFs/i.test(text)]).toEqual([where, false]);
      // Any sentence about picker GIFs in direct messages says they come from GIPHY, never that Rora stores or checks them.
      for (const sentence of text.split(/(?<=[.;])\s+/)) {
        if (/GIF/.test(sentence) && /direct messages|Look Into/.test(sentence) && /clearance|checked|scan|stores them|before Rora stores/i.test(sentence)) {
          expect([where, sentence]).toEqual([where, expect.stringMatching(/not checked by Rora|doesn't store/)]);
        }
      }
    }
  });
});
