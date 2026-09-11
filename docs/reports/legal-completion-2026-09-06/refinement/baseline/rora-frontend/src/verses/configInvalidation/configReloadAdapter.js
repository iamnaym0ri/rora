// =====================================================================
// Variant Layer — Config-invalidation reload adapter (Gate K §16 / D-030 / F-01)
// =====================================================================
//
// PURE, framework-free factory for the controller's injected `refetch(...)`.
// Separated out of the React hook so the exact SUCCESS/FAILURE contract can be
// unit-tested against the REAL semantics (no React, no Supabase, no network).
//
// D-030 requires the controller to advance its retained revision ONLY after an
// authoritative reload actually applied. F-01 (independent audit) was a
// FALSE-SUCCESS: the host `refetchVerse()` catches its own `/verses/enter/:id`
// failure and RETURNS null (it does NOT throw); the previous adapter only treated
// a *thrown* error as failure, so a failed reload was reported `{ ok: true }`, the
// controller advanced retained revision N->N+1 while the rendered Verse stayed at
// N, and the duplicate N+1 signal was then suppressed as equal.
//
// Contract of the injected `reload({ reason, verseId })`:
//   - resolves to a TRUTHY value ONLY when the authoritative entry fetch
//     succeeded and its Verse data was applied;
//   - resolves to null / undefined / false (or REJECTS) when it FAILED.
//
// The returned `refetch({ reason })`:
//   - reports { ok: false } on a failed / absent reload, so the controller keeps
//     retained revision N and the SAME higher-revision signal (or a reconnect)
//     retries — no manual reload is ever required;
//   - only on a successfully applied reload does it best-effort read the
//     authoritative current config revision from the OWNER capability endpoint
//     (NEVER the broadcast payload) so the controller's dedup stays precise. A
//     failure of that best-effort revision refresh still reports ok — the reload
//     already applied; retained simply stays put until the next signal.

export function makeConfigReloadRefetch({ reload, fetchCapability, verseId } = {}) {
  return async function refetch({ reason } = {}) {
    // (1) Reload authoritative owner/config/overview state. The broadcast payload
    //     is NEVER passed here — only the reason. A falsy result OR a throw means
    //     the authoritative reload FAILED -> not-ok (retained does NOT advance).
    let applied;
    try {
      if (typeof reload !== "function") return { ok: false, reason: "no_reload" };
      applied = await reload({ reason, verseId });
    } catch {
      return { ok: false, reason: "reload_threw" };
    }
    if (!applied) return { ok: false, reason: "reload_not_applied" };

    // (2) Best-effort authoritative revision refresh (the reload already applied).
    try {
      const capNow = typeof fetchCapability === "function" ? await fetchCapability(verseId) : null;
      const rev = capNow && Number.isFinite(Number(capNow.configRevision)) ? Number(capNow.configRevision) : null;
      return rev == null ? { ok: true } : { ok: true, configRevision: rev };
    } catch {
      return { ok: true };
    }
  };
}
