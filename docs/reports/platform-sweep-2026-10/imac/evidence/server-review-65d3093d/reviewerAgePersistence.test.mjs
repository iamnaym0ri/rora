// PS-AGE-API-031 / 903 (Round 2, §9.3): the age-signal endpoint's service and
// the push time-zone write. Fixture proof (in-memory double); mock signals
// only, never a real minor.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/ageSignalService.test.mjs

import { describe, expect, test } from "vitest";
import { recordAgeSignal, readEffectiveAgeStatus, installAccountsForRevocation } from "../roraArch/services/accountAgeSignalService.js";
import { recordInstallationTimeZone } from "../pushArch/pushInstallationModel.js";
import { storeAgeSignalSchema, playAgeSignalsToWire, effectiveAgeStatus } from "../roraArch/contracts/storeAgeSignal.js";
import { pushRegisterSchema } from "../roraArch/schemas/pushSchemas.js";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";

function fakeDb({ account = { birth_date: "1990-01-01" }, failUpsert = false, signalReadError = null } = {}) {
  const state = { signals: [], updates: [], selects: [] };
  return {
    state,
    from(table) {
      const filters = [];
      const q = {
        select: (cols) => { state.selects.push({ table, cols }); return q; },
        eq: (c, v) => { filters.push([c, v]); return q; },
        in: (c, vs) => { filters.push([c, (row) => vs.includes(row[c])]); return q; },
        maybeSingle: async () => ({ data: table === "rora" ? account : null, error: null }),
        upsert: async (row, opts) => {
          if (failUpsert) return { error: { message: "down" } };
          expect(opts).toEqual({ onConflict: "user_id,platform" });
          state.signals = state.signals.filter((s) => !(s.user_id === row.user_id && s.platform === row.platform)).concat(row);
          return { error: null };
        },
        update: (patch) => { state.updates.push({ table, patch, filters }); return q; },
        then: (resolve, reject) => {
          if (table === "account_age_signals" && signalReadError) return Promise.resolve({ data: null, error: signalReadError }).then(resolve, reject);
          if (table === "account_age_signals") return Promise.resolve({ data: state.signals.filter((s) => filters.every(([c, v]) => (typeof v === "function" ? v(s) : s[c] === v))), error: null }).then(resolve, reject);
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        },
      };
      return q;
    },
  };
}
const NOW = new Date("2026-10-29T12:00:00Z");
const sig = (over = {}) => storeAgeSignalSchema.parse({ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: "2026-10-29T11:00:00Z", ...over });


// Reviewer reproductions: PASS means the unsafe candidate behavior was reproduced.
describe("reviewer: repeated age signals", () => {
  for (const status of ["declined", "unavailable", "error"]) test(`known minor is erased by ${status}`, async () => {
    const db = fakeDb();
    expect((await recordAgeSignal({userId: 930001, signal: sig()}, {db,now:NOW})).ageStatus.minorMode).toBe(true);
    const result = await recordAgeSignal({userId:930001, signal:sig({status,lowerBound:null,upperBound:null,observedAt:"2026-10-29T12:00:00Z"})}, {db,now:NOW});
    expect(result.ageStatus).toMatchObject({band:"adult",minorMode:false,restricted:false});
  });
  test("a routine new minor report clears an already revoked consent", async () => {
    const db=fakeDb();
    expect((await recordAgeSignal({userId:930001,signal:sig({consentStatus:"revoked"})},{db,now:NOW})).ageStatus.restricted).toBe(true);
    expect((await recordAgeSignal({userId:930001,signal:sig({observedAt:"2026-10-29T12:00:00Z"})},{db,now:NOW})).ageStatus).toMatchObject({restricted:false,consentRevoked:false});
  });
  test("an older adult signal replaces a newer minor signal", async () => {
    const db=fakeDb();
    await recordAgeSignal({userId:930001,signal:sig()},{db,now:NOW});
    expect((await recordAgeSignal({userId:930001,signal:sig({lowerBound:18,upperBound:null,observedAt:"2026-10-28T12:00:00Z"})},{db,now:NOW})).ageStatus.minorMode).toBe(false);
  });
  test("transient Play error clears the only revocation correlation", async () => {
    const db=fakeDb();
    const shared=sig({platform:"android",source:"google_play_age_signals",installId:"synthetic-install-A"});
    await recordAgeSignal({userId:930001,signal:shared},{db,now:NOW});
    expect(await installAccountsForRevocation(["synthetic-install-A"],{db})).toEqual([930001]);
    const error=sig({platform:"android",source:"google_play_age_signals",status:"error",lowerBound:null,upperBound:null});
    await recordAgeSignal({userId:930001,signal:error},{db,now:NOW});
    expect(await installAccountsForRevocation(["synthetic-install-A"],{db})).toEqual([]);
  });
  test("another active device replaces the first revocation correlation", async () => {
    const db=fakeDb();
    for(const id of ["synthetic-install-A","synthetic-install-B"]) await recordAgeSignal({userId:930001,signal:sig({platform:"android",source:"google_play_age_signals",installId:id})},{db,now:NOW});
    expect(await installAccountsForRevocation(["synthetic-install-A"],{db})).toEqual([]);
    expect(await installAccountsForRevocation(["synthetic-install-B"],{db})).toEqual([930001]);
  });
});
