// RESERVATION ADDRESSES — the codec for username reservations and requests.
// Each mode writes exactly what it promises; a sealed address opens only as a
// reservation (or request); the admin row never carries sealed columns; the
// address filter is a substring match while plaintext is authoritative and an
// exact keyed match once it is not; address sorts are unavailable when sealed.

import { beforeAll, describe, expect, test } from "vitest";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

process.env.RORA_DATA_KEY_ACTIVE = "k1"; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
process.env.RORA_INDEX_KEY_ACTIVE = "k1"; process.env.RORA_INDEX_KEY_K1 = generateKeyMaterial();
let codec; let fields;
beforeAll(async () => {
  resetKeyringCache();
  codec = await import("../roraArch/contracts/reservationEmail.js");
  fields = await import("../roraArch/contracts/protectedFields.js");
});

function recorder() {
  const calls = [];
  const q = { ilike: (...a) => (calls.push(["ilike", ...a]), q), in: (...a) => (calls.push(["in", ...a]), q), or: (...a) => (calls.push(["or", ...a]), q) };
  return { q, calls };
}

describe("reservation address codec", () => {
  test("off, dual and sealed write what they promise, and sealed opens only as a reservation", () => {
    expect(codec.reservationEmailColumns("a@b.co", { mode: "off" })).toEqual({ reserved_for_email: "a@b.co" });
    const dual = codec.reservationEmailColumns("a@b.co", { mode: "dual" });
    expect(dual.reserved_for_email).toBe("a@b.co"); expect(dual.reserved_for_email_bidx).toBe(fields.emailIndex("a@b.co"));
    const sealed = codec.reservationEmailColumns("A@B.co", { mode: "sealed" });
    expect(sealed.reserved_for_email).toBeNull();
    expect(codec.openReservationEmail(sealed)).toBe("a@b.co");
    expect(() => codec.openReservationRequestEmail({ kickstarter_email_enc: sealed.reserved_for_email_enc })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    const req = codec.reservationRequestEmailColumns("r@b.co", { mode: "sealed" });
    expect(req.kickstarter_email).toBeNull(); expect(codec.openReservationRequestEmail(req)).toBe("r@b.co");
  });

  test("the admin row carries the resolved address and no sealed columns", () => {
    const row = { id: 1, username: "u", ...codec.reservationEmailColumns("x@y.co", { mode: "sealed" }) };
    expect(codec.publicReservationRow(row)).toEqual({ id: 1, username: "u", reserved_for_email: "x@y.co" });
  });

  test("the address filter: substring while off, keyed exact match once sealed, both while dual", () => {
    let r = recorder(); codec.filterReservationsByEmail(r.q, "x@y.co", { pattern: "%x@y%", mode: "off" });
    expect(r.calls).toEqual([["ilike", "reserved_for_email", "%x@y%"]]);
    r = recorder(); codec.filterReservationsByEmail(r.q, "X@Y.co", { pattern: "%X@Y.co%", mode: "sealed" });
    expect(r.calls).toEqual([["in", "reserved_for_email_bidx", fields.emailIndexCandidates("x@y.co")]]);
    r = recorder(); codec.filterReservationsByEmail(r.q, "x@y.co", { pattern: "%x@y.co%", mode: "dual" });
    expect(r.calls[0][0]).toBe("or");
    expect(r.calls[0][1]).toContain("reserved_for_email_bidx.in.(");
    expect(r.calls[0][1]).toContain('reserved_for_email.ilike."%x@y.co%"');
    expect(codec.addressSortAvailable({ mode: "sealed" })).toBe(false);
    expect(codec.addressSortAvailable({ mode: "dual" })).toBe(true);
  });
});
