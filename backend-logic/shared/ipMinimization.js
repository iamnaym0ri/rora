// STORED ADDRESSES — keep the network, not the person's exact connection.
//
// Audit rows, moderation events, operation runs and privileged sessions used
// to store the full client address. Nothing reads those stored values for a
// security decision: rate limits and the privileged IP allowlist act on the
// LIVE request address at the moment of the request (privilegeAuthService
// `isIpAllowed`, `ipRateKey`), and the portal only displays what was stored.
// So what is stored is coarsened to the prefix the session device descriptor
// already uses — /24 for IPv4, /48 for IPv6 — which still answers "same
// network as before?" without retaining an exact endpoint. Where an exact
// value is ever needed again it must be sealed, not stored plain; no caller
// needs one today.

import { coarsenAddress } from "../roraArch/contracts/sessionDevice.js";

export function minimizeStoredAddress(address) {
  return coarsenAddress(address);
}
