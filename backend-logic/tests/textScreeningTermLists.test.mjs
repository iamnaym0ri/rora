/**
 * The extreme-only term lists (owner decision 25 Nov 2026, #2834; built from the
 * PS-SAFE-API-011 lists of 29 Oct). REAL loader and matcher over the REAL term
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
const CATEGORIES = ["slur", "hate", "threat", "self_harm", "child_exploitation"];
const SOURCE = /^(dsojevic\/profanity-list@c27924319aa9bd6f917e3782b4f4b6604a50b652#[a-z0-9 -]+(\+plural)?|LDNOOBW@5faf2ba42d7b1c0977169ec3611df25a3c08eb13|operator)$/;
const decision = (text) => screenText(text).decision;
const RANK = { allow: 0, hold: 1, refuse: 2 };

describe("the files", () => {
  test("all eight files load (operator + seven languages); every version is reported", () => {
    expect(TERM_FILE_NAMES).toEqual(["operator", ...LANGS]);
    const list = loadTermList();
    expect(list.versions).toEqual(["operator-2026-11-25.1", ...LANGS.map((l) => `${l}-2026-11-25.1`)]);
    expect(list.terms.length).toBe(TERM_FILE_NAMES.reduce((n, name) => n + file(name).terms.length, 0));
  });
  // Owner decision, 25 Nov 2026 (#2834): the extreme-only list. Every real entry refuses (no hold tier); each names
  // its category; ids are opaque and carry the category, never the term.
  test.each(LANGS)("%s: refuse only; every entry has an opaque id, a category, its language, a pinned source", (lang) => {
    const doc = file(lang);
    expect(new Set(doc.terms.map((t) => t.tier))).toEqual(new Set(["refuse"]));
    const ids = new Set();
    for (const t of doc.terms) {
      expect(CATEGORIES).toContain(t.category);
      expect(t.id).toMatch(new RegExp(`^${lang}\\.${t.category}\\.\\d{3}$`));
      expect(normalizeText(t.id)).not.toContain(normalizeText(t.term));
      expect(t.lang).toBe(lang);
      expect(t.source).toMatch(SOURCE);
      expect(ids.has(t.id)).toBe(false); ids.add(t.id);
    }
    expect(doc.licence).toMatch(/THIRD_PARTY_NOTICES/);
  });
  test("the categories: English carries all five; every language carries slurs, threats and self-harm incitement", () => {
    expect(new Set(file("en").terms.map((t) => t.category))).toEqual(new Set(CATEGORIES));
    for (const lang of LANGS) for (const category of ["slur", "threat", "self_harm"]) {
      expect(file(lang).terms.some((t) => t.category === category), `${lang} ${category}`).toBe(true);
    }
  });
  test("the operator file: the refuse canary, and the nonsense hold canary as the ONLY hold entry anywhere", () => {
    expect(decision("zqxv-canary-refuse")).toBe("refuse");
    expect(decision("a note with zqxv-canary-hold inside")).toBe("hold");
    expect(file("operator").terms.map((t) => [t.id, t.tier, t.category])).toEqual([["canary.refuse", "refuse", "canary"], ["canary.hold", "hold", "canary"]]);
    expect(loadTermList().terms.filter((t) => t.tier === "hold").map((t) => t.id)).toEqual(["canary.hold"]);
  });
});

describe("ordinary swearing, insults and crude language are never caught (owner: \"fuck\" passes)", () => {
  const SWEARING = {
    en: ["fuck this", "what the fuck", "this shit is broken", "you're an asshole", "fucking idiot", "bitch please", "damn it", "piss off", "you suck", "bloody hell"],
    es: ["joder, qué mierda", "eres un gilipollas", "me cago en todo", "qué coño"],
    fr: ["putain de merde", "quel connard", "va te faire voir", "c'est chiant"],
    de: ["scheiße, verdammt", "du Arschloch", "halt die Klappe", "so ein Mist"],
    ja: ["くそったれ", "ばかやろう", "うるせえ", "ちくしょう"],
    ko: ["씨발", "개새끼", "미친놈", "존나 짜증나"],
    "zh-Hant": ["幹", "他媽的", "靠北", "白癡"],
  };
  test.each(Object.keys(SWEARING))("%s", (lang) => {
    for (const text of SWEARING[lang]) expect(decision(text), text).toBe("allow");
  });
  test("ordinary words that sit next to the removed or curated entries", () => {
    for (const text of ["kill all the bugs in this code", "death to the 9am meeting", "we shoot the school photo tomorrow", "the bomb squad arrived",
      "去年死去的貓", "死ねばいいのにって冗談", "죽어라고 공부했다", "今日は死ぬほど暑い"]) {
      // "死ねばいいのに" is listed; the Japanese line above is the one recorded limit (whole-term matching in CJK).
      if (text.startsWith("死ねばいいのに")) { expect(decision(text)).toBe("refuse"); continue; }
      expect(decision(text), text).toBe("allow");
    }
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
