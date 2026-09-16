// VERIFICATION-CODE ADDRESS FILTER — the address never becomes filter syntax.
//
// `codeAddressFilter` builds a PostgREST `or=(...)` string in dual mode, which
// is a grammar: `,` separates terms and `(` `)` group them. An address is user
// input, and an unquoted one carrying those characters rewrites the filter tree
// instead of being compared against — so a lookup could match rows it should
// not, or none at all.
//
// The filter is module-private, so it is exercised through the model with a
// stand-in query builder that records what it was handed. `shared/db.js` is
// mocked, so nothing connects and no environment file is read.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";
import { quoteFilterValue } from "../roraArch/contracts/protectedFields.js";

const state = vi.hoisted(() => ({ calls: [] }));

vi.mock("../shared/db.js", () => {
  const q = {
    select: () => q,
    update: () => q,
    eq: () => q,
    is: () => q,
    gt: () => q,
    order: () => q,
    limit: () => q,
    in(col, values) { state.calls.push(["in", col, values]); return q; },
    or(expr) { state.calls.push(["or", expr]); return q; },
    ilike(col, pattern) { state.calls.push(["ilike", col, pattern]); return q; },
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then(resolve) { return Promise.resolve({ data: null, error: null }).then(resolve); },
  };
  return { supabase: { from: () => q } };
});

process.env.RORA_DATA_KEY_ACTIVE = "k1";
process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
process.env.RORA_INDEX_KEY_ACTIVE = "k1";
process.env.RORA_INDEX_KEY_K1 = generateKeyMaterial();
resetKeyringCache();

const { getActiveVerificationCode } = await import("../roraArch/models/authOnboardingModel.js");

// Every character here means something to PostgREST's filter grammar.
const HOSTILE = "a,b(c)d@example.com";

beforeEach(() => { state.calls = []; });

describe("quoteFilterValue", () => {
  test("wraps in double quotes and escapes the quote and the backslash", () => {
    expect(quoteFilterValue("plain")).toBe('"plain"');
    expect(quoteFilterValue('a"b')).toBe('"a\\"b"');
    expect(quoteFilterValue("a\\b")).toBe('"a\\\\b"');
    // The separator and the grouping characters survive intact, quoted.
    expect(quoteFilterValue("a,b(c)")).toBe('"a,b(c)"');
  });
});

describe("dual mode", () => {
  test("the address is quoted, so its commas and parens cannot split the filter", async () => {
    process.env.RORA_PROTECTED_FIELDS = "dual";
    await getActiveVerificationCode(HOSTILE, "signup");

    const [kind, expr] = state.calls.find(([k]) => k === "or") || [];
    expect(kind).toBe("or");

    // Asserted on the whole expression rather than by splitting on `,` — the
    // quoted address contains commas, so splitting is not a parse. This is the
    // shape PostgREST reads as a single term.
    expect(expr).toContain('email.eq."a,b(c)d@example.com"');

    // And the address contributes no bare separator that could start a term.
    expect(expr.replace('"a,b(c)d@example.com"', "")).not.toContain("(c)");
  });

  test("a quote or backslash in the address is escaped, not terminating", async () => {
    process.env.RORA_PROTECTED_FIELDS = "dual";
    await getActiveVerificationCode('a"b\\c@example.com', "signup");

    const [, expr] = state.calls.find(([k]) => k === "or") || [];
    expect(expr).toContain('email.eq."a\\"b\\\\c@example.com"');
  });

  test("index tokens are quoted too, so their dots are not read as operators", async () => {
    process.env.RORA_PROTECTED_FIELDS = "dual";
    await getActiveVerificationCode("someone@example.com", "signup");

    const [, expr] = state.calls.find(([k]) => k === "or") || [];
    for (const term of expr.split(",").filter((t) => t.startsWith("email_bidx.eq."))) {
      expect(term.slice("email_bidx.eq.".length).startsWith('"')).toBe(true);
    }
  });
});

describe("the other modes are unchanged", () => {
  test("sealed passes candidates to in(), never building a filter string", async () => {
    process.env.RORA_PROTECTED_FIELDS = "sealed";
    await getActiveVerificationCode(HOSTILE, "signup");

    const call = state.calls.find(([k]) => k === "in");
    expect(call?.[1]).toBe("email_bidx");
    expect(state.calls.some(([k]) => k === "or")).toBe(false);
  });

  test("off escapes the address for ilike instead", async () => {
    process.env.RORA_PROTECTED_FIELDS = "off";
    await getActiveVerificationCode("a_b%c@example.com", "signup");

    const call = state.calls.find(([k]) => k === "ilike");
    expect(call?.[1]).toBe("email");
    expect(call?.[2]).toContain("a\\_b\\%c");
  });
});
