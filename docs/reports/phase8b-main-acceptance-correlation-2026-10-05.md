# Main acceptance — historical phone/server correlation

Status: **READ_ONLY_CORRELATION_COMPLETE**. This closes the requested historical investigation at the evidence tiers described below. It does not claim Main readiness, new phone testing, a clean-build sensory pass or live account replacement.

The helper queried retained Railway HTTP/runtime logs and database metadata in read-only transactions. No message, push, session, installation, account, schema, deployment, environment setting or phone state was changed. Parent-controlled live fixtures were left alone. Only allowlisted numeric row/event/message references, times, counts, states and public route names are retained; no installation UUID, session reference, query string, token, private portal route or raw application log is in the evidence.

## A16 logout/sign-in — 5 October

The Android supplied fixture ledger records the normal phone menu logout at 17:43:24.498Z, login at 17:43:38.687Z, registration 201 at 17:43:40.582Z and active binding/credential by 17:43:57Z. The associated report identifies installed build mc-b2 from common B `6397f654d895604caede416f54693beeedb30b41`; it also records a registration 200 and active unchanged binding after the 17:40:16Z installation, shortly before logout. These are supplied device observations, not new device operation by this helper.

Independent Railway edge records for API deployment `e5bc992c-a1e9-4485-a980-c32698cdb4db` corroborate the exchange:

| Server completion (UTC) | Route | Result |
|---|---|---|
| 17:43:25.272567682 | `POST /rora/main/logout` | 200 |
| 17:43:39.540493309 | `POST /rora/main/login` | 200 |
| 17:43:41.429548533 | `POST /rora/main/push/installations` | 201 |
| 17:43:59.693398987 | `GET /rora/main/push/display/binding` | 200 |

Phone-reported and edge-completion timestamps are different observations of the same bounded sequence; they are not presented as identical timestamps or proof of clock skew.

Historical scope uses **two observations plus the checked revision semantics**, not the current row alone. The archived server snapshot at 06:25:12.848Z has A16 installation row 1/account 30 at revision 19 and iPhone row 2/account 28 at revision 19. The read-only after-state now has:

- A16 row 1, account 30, revision **21**, attached at **17:43:41.235Z**, confirmed at **17:43:41.301Z**, protocol 2. Its named session exists, is unexpired and belongs to account 30.
- iPhone row 2, account 28, revision **19**, attached at **2026-10-04 00:28:43.048Z**, protocol 2, with its named session live and belonging to account 28. Its revision matches the archived observation, and its attachment timestamp still predates the logout.

The relevant deployment source increments a revision on detach and again on a fresh attach; ordinary same-account registration/renewal leaves it intact and returns 200. Existing-row reattachment returns 201. Coupled with Android's immediately preceding active-binding observation and the HTTP sequence, the A16's 19→21 supports one detach/re-attach, while iPhone's unchanged 19 supports preservation of that other controlled installation. The relevant binding/registration/session-store source is unchanged between historical server `235840be` and S `1941fe5e`; the 20-case earlier current-schema rehearsal remains supporting implementation evidence.

**Disposition: A7 server correlation is corroborated; no duplicate logout run is required merely to repeat this exchange.** Precision limit: the intermediate detached A16 row at revision 20 was not captured, and `detached_at`/`detached_reason` are cleared on reattachment. Therefore the exact intermediate timestamp and stored reason `logout` are not independently recoverable from these retained rows. Runtime logs contain no retained per-installation successful-detach audit to add that missing tier. “Detach inside session deletion” is the deployed implementation, not a newly observed database trace. This scope statement covers the two controlled phone installations, not an audit of every historical installation row.

No fresh message was sent during the detached interval, so this investigation does not invent a fresh-after-detach non-delivery check. Normal end-this-session/account replacement and other W-S device rows remain separately owned by the lead/device tracks. Historical same-account D3 remains passed and is not reopened.

## iPhone recorder — 4 October

Direct database evidence identifies seven accepted deliveries to installation row 2 in the two requested windows. Each has **attempts = 1**, `outcome_uncertain = false`, no last error and a distinct event/message mapping. A full accepted-window inventory confirms there are no additional accepted deliveries to that installation in these windows.

The supplied diagnostic-build NSE recording supplies actual received APS interruption level, sound flag, category and badge, plus final enriched outcome. Those values are not inferred from the quiet-period rule. Every recorded execution says details/picture succeeded. Retained HTTP logs independently show both authenticated display and avatar requests returned 200 inside each NSE receive/completion interval.

All table times below are UTC on 4 October; every display/avatar result is 200:

| Event / message / delivery | Provider accepted / attempt | NSE received | APS level / sound | Category / badge | Display / avatar completed |
|---|---|---|---|---|---|
| 1820 / 221 / 103 | 04:40:10.738 / 1 | 04:40:12.238 | active / yes | n3 / 5 | 04:40:13.540 / 04:40:14.708 |
| 1821 / 222 / 104 | 04:40:50.091 / 1 | 04:40:50.329 | passive / no | n4 / 6 | 04:40:51.636 / 04:40:52.844 |
| 1822 / 223 / 105 | 06:44:21.087 / 1 | 06:44:21.362 | active / yes | n5 / 7 | 06:44:22.667 / 06:44:24.025 |
| 1823 / 224 / 106 | 06:44:51.127 / 1 | 06:44:51.250 | passive / no | n6 / 8 | 06:44:52.504 / 06:44:53.747 |
| 1825 / 226 / 108 | 06:45:41.891 / 1 | 06:45:42.040 | passive / no | n9 / 11 | 06:45:43.231 / 06:45:44.450 |
| 1826 / 227 / 109 | 06:45:46.064 / 1 | 06:45:46.523 | passive / no | n9 / 11 | 06:45:47.796 / 06:45:48.983 |
| 1827 / 228 / 110 | 06:45:56.123 / 1 | 06:45:56.203 | passive / no | n9plus / 12 | 06:45:57.516 / 06:45:58.735 |

The source association is explicit: database rows directly join event/message/delivery IDs. The recorder and retained HTTP paths omit event IDs, so **cross-source pairing is a chronological inference**, supported by seven accepted rows, seven recorder executions and fourteen correctly ordered successful HTTP calls. It is not represented as a request-event-ID join. HTTP query strings were neither logged in this evidence nor reconstructed.

The first requested examples at 04:40 and 06:44 are thus supported by **actual first-attempt database acceptance** plus **actual diagnostic NSE active/sound fields**; later examples are passive/quiet. This is stronger than provider acceptance alone, but does not establish audible sound, screen wake, lock-screen presentation, Focus behavior or a pass on the later clean install. W-I still needs those sensory/installed tiers. A later quiet retry must never be substituted for first-alert evidence.

### Two distinct events explain the n9 / badge-11 executions

Event **1825**, message **226**, delivery **108** was accepted at **06:45:41.891Z**, attempt 1. Event **1826**, message **227**, delivery **109** was accepted at **06:45:46.064Z**, attempt 1. They are different stored messages and different inbox events, not a repeated send of one delivery. The two recorder executions at 06:45:42.040Z and 06:45:46.523Z fit those separate sends. Equal `n9`/badge 11 values alone were insufficient to call a duplicate; the stored identities resolve that question.

Message 227 already had timestamp **06:45:40.025Z**, and its event was queued at **06:45:40.854Z**, before the first of those two provider acceptances. Therefore both notifications can correctly observe the same latest unread state. The recorder's enriched detail requests also ran after all those messages existed and before the next message at 06:45:50.638Z. This explains why matching counts are compatible with distinct events; no claim is made about whether the OS showed a second visual item without a human presentation observation.

Event **1824** / message **225** / delivery **107** was suppressed as **superseded** at 06:45:40.833Z (one claim, no accepted provider send). It is not an additional missed NSE execution. Message 225 can still contribute to the canonical unread count. Event 1827 / message 228 / delivery 110 is the subsequent first-attempt accepted n9plus/badge-12 execution.

Dispatcher runtime summaries independently report seven accepted, zero retried, zero uncertain and one suppressed across the selected windows; summaries have no per-event identifier and are retained only as aggregate corroboration.

## Provenance, limits and handoff

Queried historical services:

- Oct 4 API `d01ddc01-4aa5-485e-b0c6-53d8ab58c8f8`, dispatcher `0e3cbe0b-25d9-4b7d-b900-dc3cb40603f9`, server source `235840be2c72b7d5284076934a9d1fc385adc360` from the existing deployment receipt.
- Oct 5 logout API `e5bc992c-a1e9-4485-a980-c32698cdb4db`, dispatcher `d5363011-97f2-4c53-a893-d5cbb36d6d2d`, server S `1941fe5ef4d6d41136f347e2a6946315b646930c`. No dispatcher activity was returned in the narrow logout window.

Railway HTTP query semantics matter: `anchorDate` is the start, `beforeDate` the oldest bound, `afterDate` the latest bound, with explicit before/after limits. Results were also bounded locally by timestamp. Using the two date names as ordinary after-start/before-end filters returns an unrelated latest record; that exploratory response was discarded and is not evidence. No selected query hit its 1,000-record limit.

Evidence is adjacent in `phase8b-main-acceptance-correlation-2026-10-05-evidence/`: sanitized database metadata and before snapshot; complete accepted-window inventory; narrowed Railway paths/statuses and dispatcher counts; minimized supplied NSE fields; and compact `receipt.json` with the joined presentation and inference labels. The original Android ledger and iPhone recorder remain in the lead's private context cache and were not copied wholesale into Git. No credential or member text was retained.

Return this receipt through the owner/coordinator. It resolves the possible same-event-retry interpretation, adds server corroboration to A16 A7, and preserves the exact remaining evidence limits. Live root moderation, S-next rollout, phone W-A/W-I/W-S/W-M acceptance and acknowledgment of M are outside this helper's read-only task.
