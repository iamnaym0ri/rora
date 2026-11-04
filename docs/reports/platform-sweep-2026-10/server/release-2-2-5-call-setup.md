# Release 2.2.5 — disabled call setup protocol and W-22 freeze

Base `f834e60ff9686ba7cafd2e47c236b38155425d4b`, delivered server-work #1956
(`8518a9ba-c495-471c-a02e-19a5b4ec3c25`). Task `server-fix-continue`, execution
`server-mw1ojlzv-firr7`. Source is the commit containing this report on
`server/platform-sweep-22-r`. Clean start; exact source fetched from origin,
push dry-run passed,14/14 input artifact hashes verified. Context and current
directives read first; AGENTS and brief Parts1/4/5 carried from this session.
Grouped Android #1954/#1955 read together; no extra contract scope inferred.

## Available to Android

Walkthrough `walkthrough-2026-11-04.16` replaces only
`calls.newSetupEnvelope`; all other contract sections and the previous86
desired examples are unchanged. Six examples are appended (92total).
The existing authenticated `POST /rora/main/calls/token` is still the sole
provider credential boundary. Legacy `{sessionId}` requests remain valid.
An optional `setup` object accepts:

```json
{"version":1,"encodedTransforms":true,"requiredMediaEncryption":"transport"}
```

`encodedTransforms` may be boolean or null, default null. The encryption
requirement defaults to `transport`. Unsupported versions, malformed values,
unknown fields, key material and key-message fields are rejected by the strict
nested schema with400 `validation_error`. Legacy outer fields keep the existing
schema behavior. Authentication remains ahead of validation.

Both provider-ready and provider-pending responses retain existing fields and
add a fresh setup envelope:

```json
{
  "version":1,
  "mediaEncryption":"transport",
  "e2eeEnabled":false,
  "keyExchange":null,
  "recording":false,
  "clientCapabilities":{"encodedTransforms":true,"source":"client_reported"}
}
```

The boolean is an untrusted self-report, not authority or proof of transformed
media. Missing/unknown remains null. A valid request requiring `e2ee` returns409
`call_encryption_unavailable`, after existing participant/contact/minor access
checks and before token minting. It never falls back to transport. Clients must
not retry with a weaker requirement. An older server without this envelope is
unknown, never proof of E2EE support.

The launch client may keep its existing request or send v1 transport and its
feature report. E2EE remains **OFF**, with no key exchange, transform activation,
new environment variable, persistence, media processing or token authority.
No server-side recording, transcription, compositing or call moderation was
added. Public copy stays “Calls are encrypted in transit and not recorded.”
Do not activate microphone/camera or create/join a call on receipt of this
metadata. The client implementation and physical proof belong to Android and
the iMac; this source does not claim them.

## Register and source boundary

PS-PRIV-API-101 is proposed **fixed-unverified**, carrying the server setup
facet of PS-PRIV-API-911. This was the planned groundwork gap: the base stripped
unrecognized setup and returned no policy envelope. The negative controls do
not mean the old production service claimed E2EE. Actual E2EE remains future
work, and PS-3.25 stays in_progress.

Product changes are limited to the new pure contract module, the existing
token route's schema, and the token handler's envelope/refusal. Other call
handlers, authority helpers, signed webhook, contact/minor/follow behavior,
provider grants and credential lifetime are unchanged. No SQL, dependency or
configuration changes. Two existing legal bindings (controller and service)
were mechanically refreshed;357 source bindings validate, non-binding legal
fields unchanged,activationAllowed=false. Four inherited readiness issues
remain exactly as in the base receipt.

## Exact Android W-22 request

Fetched Android `972bd13f1c54c308501faa3f762f97fc3a0b9766` (#1954).
`content-policy-freeze-request.json` sha256
`94ce4a351041562a8df3ee011c0bf656bf9e1c556ad65209a1c7eba7b2f205d0`
names the base frozen inventory sha256
`9f6599a67c90242f1dcd3be04c6b738ea0e303e38c52a114215c6dd3d65fa14a`;
both match. Added exactly `{method:GET,url:/verses/:x/content-policy}` to
`sheets.commandPanel.http.direct` in the server-owned destination inventory.
Existing entries and scanner/guard code remain unchanged. PS-FUNC-API-082
retains fixed-unverified, with this evidence appended.

`freeze-peer.mjs` runs the real scanner with a read-only test-process filesystem
overlay serving94 exact Android source blobs from Git. The resulting direct
HTTP inventory equals the updated frozen inventory; its sole difference from
the old inventory is the requested GET. No client file was copied or edited,
and no guard was bypassed in an application build. This proves the narrow
inventory correction; the full ordinary build still runs on the combined
client candidate. The local server-only frontend remains at its own source.
Intermediate legal requests were not folded: Android's final cumulative
candidate request remains the agreed fold point.

## Evidence and limits

I:73/73 Vitest in5files,22new setup cases. The new suite executes the actual
token route declaration and validator, with fixture authentication and real
handler against isolated DB/provider IO. It covers legacy compatibility,
true/false/unknown capabilities, provider pending, required-mode refusal,
malformed/version/key-field rejection, unauthenticated access, block/minor/
former-participant/outsider/ended controls, unchanged grants and no writes or
capability logs. The other51 cases retain hang-up, actual minor/follow/block
rules, readiness and call-report metadata coverage. No provider network calls.

I:exact-base service AND route chain loaded through Vite from fetched Git
bytes, against the same final22 setup fixtures:15fail/7pass, all expected
assertions, no adapter/runtime exception counted as a product failure. New
pure fixture helpers remain available to the test; this is a focused prior
route/service control, not a whole old-tree build. `baseline.config.mjs` does
not overwrite source or start the full controller/server.

C/I:14/14 contract probes across92 desired examples. They are contract/example
checks, separate from the executable handler proof. C:verify.mjs checks inputs,
exact contract/register deltas, unchanged authority/grants,357 bindings, three
unchanged deploy guards=false and unchanged legal-readiness issues.

CARRIED:the recorded A16 Android16/SystemWebView155 feature inspection satisfies
the pinned livekit-client2.17.2 predicate (ScriptTransform or sender encoded
streams). That is constructor/feature detection only, not an active transform
or call proof. The carried iMac WKWebView/Safari receipt is UNKNOWN, device
locked at that observation. No new device/browser check was made here. The
installed SDK pins remain client^2.17.2/lock2.17.2 and server^2.15.0/lock2.15.0.
`carried-capabilities.json` binds both original receipts by path and hash.

No build/install/deploy occurred; check_go was therefore not needed. No
production reads/writes, environment changes, secrets/env-file reads, emails,
social actions or real calls. MAIN UI TOUCHED:none. SWEEP-SOCIAL ledger delta0,
no reversal. Skills used:none applicable. Phones/accounts and protected media,
events and closed recovery proof preserved.

## Remaining handoff

This completes the disabled setup implementation chunk. Next server work is
cumulative package/source preparation: reconcile the implementation index,
release prerequisites and accumulated checks, then publish the reviewable
server-source. No more call feature expansion or E2EE enablement. Independent
review, final client adaptation/binding fold, combined release grant and one
final physical parity remain. C-PRIV live signed-in/moderation matrix, provider
termination verification, migration31–37 live catalog/runtime reads and W-06
hosting/store-signing facts remain carried release prerequisites. No source
or fixture pass is live/installed/owner-accepted evidence.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-call-setup.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-call-setup/
