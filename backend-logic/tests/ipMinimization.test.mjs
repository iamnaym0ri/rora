import { describe, expect, test } from "vitest";
import { minimizeStoredAddress } from "../shared/ipMinimization.js";
import { minimizeAuditPayload } from "../shared/minimizeAuditPayload.js";

describe("stored addresses are network prefixes", () => {
  test("IPv4 keeps /24, IPv6 keeps /48, the first hop of a forwarded chain is used", () => {
    expect(minimizeStoredAddress("203.0.113.42")).toBe("203.0.113.x");
    expect(minimizeStoredAddress("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3::x");
    expect(minimizeStoredAddress("198.51.100.7, 10.0.0.1")).toBe("198.51.100.x");
  });
  test("absent or unparseable input stores nothing", () => {
    expect(minimizeStoredAddress(null)).toBeNull();
    expect(minimizeStoredAddress("")).toBeNull();
    expect(minimizeStoredAddress("not an address")).toBeNull();
  });
  test("never the exact address", () => {
    expect(minimizeStoredAddress("203.0.113.42")).not.toContain("42");
  });
});

describe("audit payloads keep a client address only as its network", () => {
  test("the privilege gate's refusal context: its raw ipAddress becomes the prefix", () => {
    // privilegePolicyGate.logRejection spreads the request context (with req.ip) into the payload.
    const payload = minimizeAuditPayload({ action: "classify_content", reason: "insufficient_tier", ipAddress: "203.0.113.42", sessionId: "s-1" });
    expect(payload).toEqual({ action: "classify_content", reason: "insufficient_tier", ipAddress: "203.0.113.x", sessionId: "s-1" });
  });
  test("other spellings, IPv6 and nesting; a non-address value under an address key stores nothing", () => {
    const payload = minimizeAuditPayload({ ip: "2001:db8:85a3:8d3::1", context: { client_ip: "198.51.100.7, 10.0.0.1", remoteAddress: 7 } });
    expect(payload).toEqual({ ip: "2001:db8:85a3::x", context: { client_ip: "198.51.100.x", remoteAddress: null } });
    expect(JSON.stringify(payload)).not.toMatch(/\.42|\.7\b|8d3::1/);
  });
});
