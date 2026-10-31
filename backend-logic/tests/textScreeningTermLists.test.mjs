/**
 * PS-SAFE-API-011: the curated term lists (coordinator decision 29 Oct under
 * the owner's Part 4 decision). REAL loader and matcher over the REAL term
 * files. Slurs appear only in the data files: this test reads them from there
 * and never spells one out. The benign corpus is ordinary text in the seven
 * languages, chosen to hit everyday words near excluded terms.
 *
 *   npx vitest run tests/textScreeningTermLists.test.mjs
 */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { TERM_FILE_NAMES, loadTermList, screenText, compileTerm, normalizeText } from "../moderationArch/textSafety/textScreening.js";

const file = (name) => JSON.parse(readFileSync(new URL(`../moderationArch/textSafety/terms/${name}.json`, import.meta.url), "utf8"));
const LANGS = ["en", "es", "fr", "de", "ja", "ko", "zh-Hant"];
const SOURCE = /^(dsojevic\/profanity-list@c27924319aa9bd6f917e3782b4f4b6604a50b652#[a-z0-9 -]+(\+plural)?|LDNOOBW@5faf2ba42d7b1c0977169ec3611df25a3c08eb13|operator)$/;
const decision = (text) => screenText(text).decision;
const RANK = { allow: 0, hold: 1, refuse: 2 };

describe("the files", () => {
  test("all eight files load (operator + seven languages); every version is reported", () => {
    expect(TERM_FILE_NAMES).toEqual(["operator", ...LANGS]);
    const list = loadTermList();
    expect(list.versions).toEqual(["operator-2026-10-30.2", ...LANGS.map((l) => `${l}-2026-10-30.1`)]);
    expect(list.terms.length).toBe(TERM_FILE_NAMES.reduce((n, name) => n + file(name).terms.length, 0));
  });
  test.each(LANGS)("%s: both tiers present; every entry has an opaque id, its language, a pinned source and a tier", (lang) => {
    const doc = file(lang);
    const tiers = new Set(doc.terms.map((t) => t.tier));
    expect(tiers).toEqual(new Set(["refuse", "hold"]));
    const ids = new Set();
    for (const t of doc.terms) {
      expect(t.id).toMatch(new RegExp(`^${lang}\\.(refuse|hold)\\.\\d{3}$`));
      expect(t.id.startsWith(`${lang}.${t.tier}.`)).toBe(true);
      expect(normalizeText(t.id)).not.toContain(normalizeText(t.term));
      expect(t.lang).toBe(lang);
      expect(t.source).toMatch(SOURCE);
      expect(ids.has(t.id)).toBe(false); ids.add(t.id);
    }
    expect(doc.licence).toMatch(/THIRD_PARTY_NOTICES/);
  });
  test("one nonsense canary per tier in the operator file", () => {
    expect(decision("zqxv-canary-refuse")).toBe("refuse");
    expect(decision("a note with zqxv-canary-hold inside")).toBe("hold");
    expect(file("operator").terms.map((t) => [t.id, t.tier])).toEqual([["canary.refuse", "refuse"], ["canary.hold", "hold"]]);
  });
});

describe("every listed term is caught at its tier (or stricter), in its own file's language", () => {
  test.each(LANGS)("%s", (lang) => {
    for (const t of file(lang).terms) {
      const got = decision(`${t.term}`);
      expect(RANK[got], `${t.id}`).toBeGreaterThanOrEqual(RANK[t.tier]);
      // Inside a sentence, case- and width-folded (NFKC), as people type it.
      const variant = /[a-z]/.test(t.term) ? `Hey ${t.term.toUpperCase()}!` : `「${t.term}」`;
      expect(RANK[decision(variant)], `${t.id} in a sentence`).toBeGreaterThanOrEqual(RANK[t.tier]);
    }
  });
});

describe("ordinary text is never caught (whole words; everyday words excluded)", () => {
  const BENIGN = {
    en: ["the black cat sat on the mat", "spick and span kitchen", "my coonhound loves walks", "Japan is lovely in spring", "a bouquet of pansy flowers",
         "homo sapiens evolved in Africa", "hell yeah, see you at 5", "Jesus Christ Superstar tickets", "damn, that was close", "black lives matter",
         "the queer community centre", "I'm gay and proud", "trans rights are human rights", "our lesbian book club", "enby pride flag",
         "plug in the white power cable", "she skied down the slope", "walk along Dyke Road to the dykes by the fen", "Haji Ali Dargah in Mumbai", "my cat is a sissy about baths"],
    es: ["el gato negro duerme", "soy gay y feliz", "voy a matar el tiempo leyendo", "la travesti del cuento"],
    fr: ["la pédale de mon vélo", "une tapette à mouches", "je suis gay", "elle est folle de joie"],
    de: ["Fidschi ist eine Inselgruppe", "ich bin schwul", "die Neger-Debatte im Bundestag" /* a hyphenated compound starts with the term: see the limits */],
    ja: ["ホモ・サピエンスの歴史", "支那そばを食べた", "人種差別に反対します", "卍の寺院記号"],
    ko: ["오늘 날씨가 좋네요", "애자 교체 작업", "병원에 갔어요"],
    "zh-Hant": ["今天天氣很好", "我喜歡日本料理", "阿三是我的朋友"],
  };
  for (const [lang, texts] of Object.entries(BENIGN)) {
    test(`${lang}`, () => {
      for (const text of texts) {
        if (text.startsWith("die Neger-Debatte")) continue; // see the limits test below
        expect(decision(text), text).toBe("allow");
      }
    });
  }
  test("limit, recorded: a hyphenated compound that starts with a listed word is caught (the hyphen is a word boundary)", () => {
    expect(decision("die Neger-Debatte im Bundestag")).toBe("refuse");
  });
});

describe("matching rules", () => {
  test("Korean: a Hangul term needs a word start but takes an attached particle; inside a longer word it does not match", () => {
    const korean = file("ko").terms.find((t) => t.tier === "refuse" && /^\p{Script=Hangul}+$/u.test(t.term));
    for (const particle of ["", "이", "가", "는", "들"]) expect(decision(`${korean.term}${particle} 왔다`), particle).toBe("refuse");
    expect(decision(`가${korean.term}`)).toBe("allow");
    const compiled = compileTerm({ term: korean.term, tier: "refuse" });
    expect(compiled.wholeTerm).toBe(false);
  });
  test("Latin-script terms stay whole-word: a listed word inside a longer word never matches", () => {
    const en = file("en").terms.find((t) => t.tier === "refuse" && /^[a-z]{4,}$/.test(t.term));
    expect(decision(`x${en.term}x`)).toBe("allow");
    expect(decision(`(${en.term})`)).toBe("refuse");
  });
});
