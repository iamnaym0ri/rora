import { describe, expect, test } from "vitest";
import { minimizeStoredAddress } from "../shared/ipMinimization.js";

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
