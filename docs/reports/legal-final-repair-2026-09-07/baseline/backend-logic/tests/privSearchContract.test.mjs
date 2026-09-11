// R5 — the search-intent contract.
//
// The defect this fixes is not a slow query: it is a query that could not be
// ASKED. `/^\d+$/.test(q)` selected an id lookup for every all-digit string,
// so a user whose handle was `1234` was unreachable through the search box and
// the operator was shown an unrelated account with nothing to say a second
// reading existed.

import { describe, expect, test } from "vitest";
import {
  MATCH_MODE,
  escapeLikePattern,
  matchesRegistryTerm,
  parseUserQuery,
} from "../moderationArch/privilege/privSearchContract.js";

describe("parseUserQuery — explicit intent", () => {
  test("user: means an account id", () => {
    expect(parseUserQuery("user:1234")).toMatchObject({ intent: "id", id: 1234, explicit: true });
  });

  test("@ means a handle, literally, even when it is all digits", () => {
    // The whole point. `@1234` is a handle search, not an id lookup.
    expect(parseUserQuery("@1234")).toMatchObject({ intent: "handle", handle: "1234", id: null, explicit: true });
  });

  test("an explicit user: with a non-numeric value is refused, not reinterpreted", () => {
    // Falling back to a handle search would answer a question nobody asked and
    // could show the wrong account under a label that says "id".
    expect(parseUserQuery("user:alice")).toMatchObject({ intent: "id", id: null, explicit: true });
  });

  test("the prefixes are case-insensitive where a person would expect it", () => {
    expect(parseUserQuery("USER:99")).toMatchObject({ intent: "id", id: 99 });
  });
});

describe("parseUserQuery — inferred intent", () => {
  test("a bare number is AMBIGUOUS and keeps both readings", () => {
    const parsed = parseUserQuery("1234");
    expect(parsed.intent).toBe("ambiguous");
    expect(parsed.id).toBe(1234);
    expect(parsed.handle).toBe("1234");
    expect(parsed.explicit).toBe(false);
  });

  test("a bare word is a handle", () => {
    expect(parseUserQuery("alice")).toMatchObject({ intent: "handle", handle: "alice", explicit: false });
  });

  test("anything containing @ in the middle is an email", () => {
    expect(parseUserQuery("someone@example.com")).toMatchObject({
      intent: "email", email: "someone@example.com",
    });
  });

  test("@ followed by an address is an email, not a handle called 'a@b'", () => {
    expect(parseUserQuery("@someone@example.com")).toMatchObject({
      intent: "email", email: "someone@example.com", explicit: true,
    });
  });

  test("email is lowercased; handles are not", () => {
    expect(parseUserQuery("Someone@Example.COM").email).toBe("someone@example.com");
    expect(parseUserQuery("@AliceB").handle).toBe("AliceB");
  });

  test("empty and whitespace are neither", () => {
    expect(parseUserQuery("").intent).toBe("empty");
    expect(parseUserQuery("   ").intent).toBe("empty");
    expect(parseUserQuery(null).intent).toBe("empty");
  });
});

describe("escapeLikePattern", () => {
  test("a percent in a query matches a literal percent, not everything", () => {
    // Unescaped, `%` in a username search is "match every row" — a wrong
    // answer AND an unbounded scan issued from a search box.
    expect(escapeLikePattern("100%")).toBe("100\\%");
  });

  test("an underscore matches a literal underscore, not any character", () => {
    expect(escapeLikePattern("a_b")).toBe("a\\_b");
  });

  test("a backslash is escaped so it cannot escape the escaping", () => {
    expect(escapeLikePattern("a\\b")).toBe("a\\\\b");
  });

  test("ordinary text is unchanged", () => {
    expect(escapeLikePattern("alice.bee-1")).toBe("alice.bee-1");
  });
});

describe("matchesRegistryTerm", () => {
  const operation = {
    id: "platform.fulfillment.reopen_blast",
    label: "Reopen reservation blast",
    aliases: ["fulfillment"],
  };

  test("matches a human label", () => {
    expect(matchesRegistryTerm("reopen", operation)).toBe(true);
  });

  test("matches the full dotted id", () => {
    expect(matchesRegistryTerm("platform.fulfillment", operation)).toBe(true);
  });

  test("matches ONE SEGMENT of a dotted id without knowing the prefix", () => {
    // An operator who knows the system but not the namespace should still find
    // it; requiring the full prefix makes the registry unsearchable in practice.
    expect(matchesRegistryTerm("fulfil", operation)).toBe(true);
  });

  test("does not match an unrelated term", () => {
    expect(matchesRegistryTerm("emergency", operation)).toBe(false);
  });

  test("an empty term matches nothing rather than everything", () => {
    expect(matchesRegistryTerm("", operation)).toBe(false);
    expect(matchesRegistryTerm("   ", operation)).toBe(false);
  });

  test("matching is case-insensitive", () => {
    expect(matchesRegistryTerm("REOPEN", operation)).toBe(true);
  });
});

describe("MATCH_MODE", () => {
  test("names how a result was found so the UI can state it", () => {
    expect(Object.values(MATCH_MODE)).toEqual(["exact_id", "handle_contains", "email_contains"]);
  });
});
