// R3 — the privileged list-query contract.
//
// These endpoints started accepting parameters from a browser in this pass, so
// the parsing layer is the thing worth testing hardest: an enum that leaks a
// caller's string, an offset that goes negative, an identifier that carries a
// comma into a PostgREST filter, or a `total` that reports 0 when it is really
// unknown are all defects the UI cannot compensate for.

import { describe, expect, test } from "vitest";
import {
  ACTOR_TIER_VOCABULARY,
  AUDIT_ACTION_VOCABULARY,
  AUDIT_TARGET_VOCABULARY,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  QUEUE_ORIGIN_VOCABULARY,
  QUEUE_SORT_VOCABULARY,
  describePage,
  parseEnum,
  parseIdentifier,
  parseInstant,
  parsePage,
} from "../moderationArch/privilege/privQueryContract.js";
import { PRIV_AUDIT_ACTIONS, PRIV_AUDIT_TARGETS } from "../moderationArch/shared/contracts.js";

describe("parsePage", () => {
  test("defaults when nothing is supplied", () => {
    expect(parsePage({})).toEqual({ limit: DEFAULT_PAGE_SIZE, offset: 0 });
  });

  test("clamps an oversized limit rather than honouring it", () => {
    expect(parsePage({ limit: "100000" }).limit).toBe(MAX_PAGE_SIZE);
  });

  test("a negative or zero limit falls back to the default, never to 0", () => {
    // A limit of 0 with `.range(offset, offset - 1)` is an inverted range, and
    // PostgREST answers an inverted range with an error or an empty page that
    // reads as "no results".
    expect(parsePage({ limit: "0" }).limit).toBe(DEFAULT_PAGE_SIZE);
    expect(parsePage({ limit: "-5" }).limit).toBe(DEFAULT_PAGE_SIZE);
  });

  test("a negative offset becomes 0", () => {
    expect(parsePage({ offset: "-40" }).offset).toBe(0);
  });

  test("non-numeric input does not produce NaN", () => {
    const page = parsePage({ limit: "all", offset: "last" });
    expect(Number.isInteger(page.limit)).toBe(true);
    expect(Number.isInteger(page.offset)).toBe(true);
  });

  test("a caller-supplied maxLimit still cannot be exceeded", () => {
    expect(parsePage({ limit: "500" }, { defaultLimit: 100, maxLimit: 200 }).limit).toBe(200);
  });
});

describe("parseEnum", () => {
  test("returns a member of the closed set", () => {
    expect(parseEnum("verse", QUEUE_ORIGIN_VOCABULARY)).toBe("verse");
  });

  test("refuses a non-member instead of passing it through", () => {
    expect(parseEnum("everything", QUEUE_ORIGIN_VOCABULARY)).toBeNull();
  });

  test("refuses a PostgREST filter fragment", () => {
    expect(parseEnum("main,or(x.eq.1)", QUEUE_ORIGIN_VOCABULARY)).toBeNull();
  });

  test("an absent value takes the declared fallback", () => {
    expect(parseEnum(undefined, QUEUE_SORT_VOCABULARY, "time-desc")).toBe("time-desc");
    expect(parseEnum("", QUEUE_SORT_VOCABULARY, "time-desc")).toBe("time-desc");
  });

  test("is not case-insensitive: a near-miss is a miss", () => {
    expect(parseEnum("VERSE", QUEUE_ORIGIN_VOCABULARY)).toBeNull();
  });
});

describe("parseIdentifier", () => {
  test("accepts the identifier shapes this system issues", () => {
    expect(parseIdentifier("11111111-1111-4111-8111-111111111111"))
      .toBe("11111111-1111-4111-8111-111111111111");
    expect(parseIdentifier("platform.fulfillment.reopen_blast"))
      .toBe("platform.fulfillment.reopen_blast");
    expect(parseIdentifier("user:1234")).toBe("user:1234");
  });

  test("REFUSES rather than sanitises", () => {
    // The distinction matters: stripping the comma out of "abc,def" would turn
    // a malformed lookup into a lookup for a DIFFERENT, valid-looking id.
    expect(parseIdentifier("abc,def")).toBeNull();
    expect(parseIdentifier("abc)")).toBeNull();
    expect(parseIdentifier("abc def")).toBeNull();
    expect(parseIdentifier("*")).toBeNull();
  });

  test("is length-bounded", () => {
    expect(parseIdentifier("a".repeat(129))).toBeNull();
    expect(parseIdentifier("a".repeat(128))).toHaveLength(128);
  });

  test("empty and absent are null, not an empty predicate", () => {
    expect(parseIdentifier("")).toBeNull();
    expect(parseIdentifier(null)).toBeNull();
    expect(parseIdentifier(undefined)).toBeNull();
  });
});

describe("parseInstant", () => {
  test("normalises to ISO", () => {
    expect(parseInstant("2026-09-06")).toBe("2026-09-06T00:00:00.000Z");
  });

  test("refuses something Date cannot read", () => {
    expect(parseInstant("last tuesday")).toBeNull();
    expect(parseInstant("2026-13-45")).toBeNull();
  });

  test("absent is null", () => {
    expect(parseInstant(undefined)).toBeNull();
    expect(parseInstant("")).toBeNull();
  });
});

describe("describePage", () => {
  test("total is the matching set, not the page", () => {
    const page = describePage({ items: new Array(50), total: 812, limit: 50, offset: 0 });
    expect(page.returned).toBe(50);
    expect(page.total).toBe(812);
    expect(page.totalIsKnown).toBe(true);
    expect(page.hasMore).toBe(true);
  });

  test("an UNKNOWN total is null, never 0", () => {
    // The recon found the portal rendering an unavailable number and an empty
    // result identically. `0` would read as "the queue is empty".
    const page = describePage({ items: new Array(50), total: null, limit: 50, offset: 0 });
    expect(page.total).toBeNull();
    expect(page.totalIsKnown).toBe(false);
  });

  test("with an unknown total, a full page still implies more", () => {
    expect(describePage({ items: new Array(50), total: null, limit: 50, offset: 0 }).hasMore).toBe(true);
    expect(describePage({ items: new Array(12), total: null, limit: 50, offset: 0 }).hasMore).toBe(false);
  });

  test("the last page reports no more", () => {
    const page = describePage({ items: new Array(12), total: 62, limit: 50, offset: 50 });
    expect(page.hasMore).toBe(false);
    expect(page.total).toBe(62);
  });

  test("a genuinely empty result is 0 with the total known", () => {
    const page = describePage({ items: [], total: 0, limit: 50, offset: 0 });
    expect(page.total).toBe(0);
    expect(page.totalIsKnown).toBe(true);
    expect(page.hasMore).toBe(false);
  });
});

describe("declared vocabularies", () => {
  test("audit facets come from the contract, covering every emittable value", () => {
    for (const action of Object.values(PRIV_AUDIT_ACTIONS)) {
      expect(AUDIT_ACTION_VOCABULARY).toContain(action);
    }
    for (const target of Object.values(PRIV_AUDIT_TARGETS)) {
      expect(AUDIT_TARGET_VOCABULARY).toContain(target);
    }
  });

  test("vocabularies are frozen, deduplicated and sorted", () => {
    for (const vocab of [AUDIT_ACTION_VOCABULARY, AUDIT_TARGET_VOCABULARY, ACTOR_TIER_VOCABULARY,
      QUEUE_ORIGIN_VOCABULARY, QUEUE_SORT_VOCABULARY]) {
      expect(Object.isFrozen(vocab)).toBe(true);
      expect(new Set(vocab).size).toBe(vocab.length);
    }
    expect([...AUDIT_ACTION_VOCABULARY]).toEqual([...AUDIT_ACTION_VOCABULARY].sort());
  });

  test("the tier vocabulary is ordered least to most privileged", () => {
    expect(ACTOR_TIER_VOCABULARY).toEqual(["mod", "admin", "root"]);
  });
});
