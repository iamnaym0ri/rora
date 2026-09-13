// PROTECTED FIELDS — the codec's promises, with synthetic keys.
//
// A sealed email opens only for its own row; the blind index is equal for
// equal addresses after normalisation and useless without the key; the age
// derivatives put 15/16/17/18 on the right side of each boundary, handle a
// leap-day birthday, and never expose a transition date; each rollout mode
// writes exactly the columns it promises.

import { describe, expect, test } from "vitest";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";
import {
  ageDerivatives, birthdayColumns, emailColumns, emailIndex, emailIndexCandidates, openBirthday, openEmail,
  protectedFieldsMode, resolveEmail, sealBirthday, sealEmail,
} from "../roraArch/contracts/protectedFields.js";

const env = {
  RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(),
  RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
};
resetKeyringCache();

describe("mode", () => {
  test("defaults to off, accepts the three modes, refuses anything else", () => {
    expect(protectedFieldsMode({})).toBe("off");
    expect(protectedFieldsMode({ RORA_PROTECTED_FIELDS: "Dual" })).toBe("dual");
    expect(protectedFieldsMode({ RORA_PROTECTED_FIELDS: "sealed" })).toBe("sealed");
    expect(() => protectedFieldsMode({ RORA_PROTECTED_FIELDS: "on" })).toThrow(expect.objectContaining({ code: "protected_fields_mode_invalid" }));
  });
});

describe("email", () => {
  test("seals for its row and opens only there", () => {
    const sealed = sealEmail({ id: 42, email: "Person@Example.com", env });
    expect(openEmail({ id: 42, sealed, env })).toBe("person@example.com");
    expect(() => openEmail({ id: 43, sealed, env })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    expect(() => openEmail({ table: "pending_signups", id: 42, sealed, env })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    expect(sealEmail({ id: 1, email: "  ", env })).toBeNull();
    expect(openEmail({ id: 1, sealed: null, env })).toBeNull();
  });

  test("the index is keyed and normalised, and rotation candidates include older keys", () => {
    expect(emailIndex("Person@Example.com", env)).toBe(emailIndex(" person@example.com\n", env));
    expect(emailIndex("person@example.com", env)).toMatch(/^bidx\.v1\.email\.k1\./);
    expect(emailIndex("", env)).toBeNull();
    const rotated = { ...env, RORA_INDEX_KEY_ACTIVE: "k2", RORA_INDEX_KEY_K2: generateKeyMaterial() };
    resetKeyringCache();
    const candidates = emailIndexCandidates("person@example.com", rotated);
    expect(candidates[0]).toMatch(/\.k2\./);
    expect(candidates[1]).toBe(emailIndex("person@example.com", env));
    resetKeyringCache();
  });

  test("columns per mode: off writes plaintext; dual writes both; sealed writes no plaintext", () => {
    expect(emailColumns({ id: 7, email: "A@B.C", mode: "off", env })).toEqual({ email: "a@b.c" });
    const dual = emailColumns({ id: 7, email: "A@B.C", mode: "dual", env });
    expect(dual.email).toBe("a@b.c");
    expect(dual.email_bidx).toBe(emailIndex("a@b.c", env));
    expect(openEmail({ id: 7, sealed: dual.email_enc, env })).toBe("a@b.c");
    const sealed = emailColumns({ id: 7, email: "A@B.C", mode: "sealed", env });
    expect(sealed.email).toBeNull();
    expect(sealed.email_enc).toBeTruthy();
  });

  test("resolveEmail prefers the mode's source and never invents an address", () => {
    const row = { id: 9, email: "plain@example.com", email_enc: sealEmail({ id: 9, email: "sealed@example.com", env }) };
    expect(resolveEmail({ row, mode: "dual", env })).toBe("plain@example.com");
    expect(resolveEmail({ row, mode: "sealed", env })).toBe("sealed@example.com");
    expect(resolveEmail({ row: { id: 9, email: null, email_enc: row.email_enc }, mode: "dual", env })).toBe("sealed@example.com");
    expect(resolveEmail({ row: { id: 9, email: null, email_enc: null }, mode: "sealed", env })).toBeNull();
    expect(resolveEmail({ row: null, mode: "dual", env })).toBeNull();
  });
});

describe("birthday", () => {
  const asOf = new Date("2026-09-13T12:00:00.000Z");

  test("the boundaries: 15 is under_16, 16 and 17 are minors, 18 is an adult", () => {
    expect(ageDerivatives("2011-09-14", asOf)).toEqual({ ageBand: "under_16", isMinor: true });  // 15, birthday tomorrow
    expect(ageDerivatives("2010-09-13", asOf)).toEqual({ ageBand: "16_17", isMinor: true });      // 16 today
    expect(ageDerivatives("2008-09-14", asOf)).toEqual({ ageBand: "16_17", isMinor: true });      // 17, birthday tomorrow
    expect(ageDerivatives("2008-09-13", asOf)).toEqual({ ageBand: "18_24", isMinor: false });     // 18 today
    expect(ageDerivatives("1990-01-01", asOf)).toEqual({ ageBand: "35_44", isMinor: false });
  });

  test("a leap-day birthday turns 18 on the first of March in a common year", () => {
    expect(ageDerivatives("2008-02-29", new Date("2026-02-28T12:00:00.000Z"))).toEqual({ ageBand: "16_17", isMinor: true });
    expect(ageDerivatives("2008-02-29", new Date("2026-03-01T12:00:00.000Z"))).toEqual({ ageBand: "18_24", isMinor: false });
  });

  test("garbage yields unknown, never a band", () => {
    for (const value of ["", null, "13/09/2010", "2010-13-40", "1850-01-01", "2030-01-01"]) {
      expect(ageDerivatives(value, asOf)).toEqual({ ageBand: null, isMinor: null });
    }
  });

  test("seals for its row; the derivatives carry no date", () => {
    const sealed = sealBirthday({ id: 5, birthDate: "2008-09-14", env });
    expect(openBirthday({ id: 5, sealed, env })).toBe("2008-09-14");
    expect(() => openBirthday({ id: 6, sealed, env })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    expect(sealBirthday({ id: 5, birthDate: "not a date", env })).toBeNull();
    const columns = birthdayColumns({ id: 5, birthDate: "2008-09-14", mode: "sealed", env });
    expect(columns.birth_date).toBeNull();
    expect(columns.birth_date_enc).toBeTruthy();
    expect(Object.keys(columns).sort()).toEqual(["age_band", "birth_date", "birth_date_enc", "is_minor"]);
    expect(JSON.stringify(columns)).not.toContain("2008-09-14");
    expect(birthdayColumns({ id: 5, birthDate: "2008-09-14", mode: "off", env })).toEqual({ birth_date: "2008-09-14" });
    const dual = birthdayColumns({ id: 5, birthDate: "2008-09-14", mode: "dual", env });
    expect(dual.birth_date).toBe("2008-09-14");
    expect(typeof dual.is_minor).toBe("boolean");
  });
});
