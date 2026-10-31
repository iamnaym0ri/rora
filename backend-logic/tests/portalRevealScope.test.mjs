// PS-SAFE-API-010 (iMac review of bd51af75): the portal's root reveal is scoped
// to the exact item (subject, admission, revision). Source + pure-helper proof:
// the portal has no DOM test environment here, so this is not a rendered-browser
// claim.
//
//   npx vitest run tests/portalRevealScope.test.mjs

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { revealApplies, revealScopeKey } from "../../rora-admin-portal/src/lib/revealScope.js";

const read = (path) => readFileSync(new URL(`../../rora-admin-portal/src/${path}`, import.meta.url), "utf8");

describe("a reveal applies to the item it was pressed on, and nowhere else", () => {
  test("navigation: reveal A, open B (another subject, admission or revision): B is blurred until revealed itself", () => {
    const A = revealScopeKey({ subjectType: "post", subjectId: "1", admissionId: "adm-a", revision: 3 });
    let revealedFor = null;
    expect(revealApplies(revealedFor, A)).toBe(false);
    revealedFor = A; // root presses Reveal on A
    expect(revealApplies(revealedFor, A)).toBe(true);
    for (const B of [
      revealScopeKey({ subjectType: "post", subjectId: "2", admissionId: "adm-a", revision: 3 }),
      revealScopeKey({ subjectType: "comment", subjectId: "1", admissionId: "adm-a", revision: 3 }),
      revealScopeKey({ subjectType: "post", subjectId: "1", admissionId: "adm-b", revision: 3 }),
      revealScopeKey({ subjectType: "post", subjectId: "1", admissionId: "adm-a", revision: 4 }),
      revealScopeKey({ subjectType: "post", subjectId: "1" }),
    ]) {
      expect(B).not.toBe(A);
      expect(revealApplies(revealedFor, B), B).toBe(false);
    }
    expect(revealApplies(undefined, A)).toBe(false);
    expect(revealApplies(true, A)).toBe(false);
  });

  test("keys cannot collide by concatenation", () => {
    expect(revealScopeKey({ subjectType: "post", subjectId: "12", admissionId: "3" }))
      .not.toBe(revealScopeKey({ subjectType: "post", subjectId: "1", admissionId: "23" }));
  });

  test("both portal surfaces keep the reveal as a scoped key, never a bare flag; the detail screen also clears it on every load", () => {
    for (const path of ["screens/ContentDetailScreen.jsx", "components/HeldMediaDecisionPanel.jsx"]) {
      const source = read(path);
      expect(source, path).toContain('from "../lib/revealScope.js"');
      expect(source, path).not.toMatch(/useState\(false\);\s*\n[^\n]*\n?[^\n]*setNudityRevealed|setNudityRevealed\(true\)/);
      expect(source, path).toMatch(/const nudityRevealed = revealApplies\(revealedFor, revealKey\);/);
      expect(source, path).toContain("onReveal={() => setRevealedFor(revealKey)}");
    }
    const detail = read("screens/ContentDetailScreen.jsx");
    expect(detail).toMatch(/revealScopeKey\(\{ subjectType, subjectId, admissionId, revision: held\?\.item\?\.revision \}\)/);
    const load = detail.slice(detail.indexOf("async function loadItem()"), detail.indexOf("const subjectPath"));
    expect(load).toContain("setRevealedFor(null);");
    const panel = read("components/HeldMediaDecisionPanel.jsx");
    expect(panel).toMatch(/revealScopeKey\(\{ subjectType: item\.subjectType, subjectId: item\.subjectId, admissionId: item\.admissionId, revision: item\.revision \}\)/);
    // The hook stays above the early return (rules of hooks).
    expect(panel.indexOf("useState(null)")).toBeLessThan(panel.indexOf("if (!item) return null;"));
  });
});
