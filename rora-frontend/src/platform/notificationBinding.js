/**
 * After a session ends without a logout (a 401 or 440): is this installation
 * still enrolled for notifications? (notification contract r5 §7 rule 0, §8).
 *
 * `bindingStatus` is native's `notificationBindingStatus()`: one GET of the
 * binding route with the stored credential. Native clears a revoked binding
 * itself before it answers; `clear` then drops what JS holds too.
 * - "active", "expired", "none", "unknown" keep everything: an expired
 *   credential is refreshed at the next registration, and an offline phone or
 *   a slow server is not a boundary.
 * - A shell without the method (UNIMPLEMENTED) cannot tell expiry from
 *   revocation, so it clears, as r4 did: "unsupported".
 * - An answer that lands after another boundary (a sign-in) is "stale" and
 *   changes nothing: that boundary decides.
 */
export function createBindingCheck({ bindingStatus, boundary, clear }) {
  return async function check() {
    const generation = boundary.capture();
    let status;
    try {
      status = (await bindingStatus())?.status;
    } catch (error) {
      if (error?.code !== "UNIMPLEMENTED") return "unknown";
      status = "unsupported";
    }
    if (!boundary.current(generation)) return "stale";
    if (status === "revoked" || status === "unsupported") {
      await clear();
      return status;
    }
    return ["active", "expired", "none"].includes(status) ? status : "unknown";
  };
}
