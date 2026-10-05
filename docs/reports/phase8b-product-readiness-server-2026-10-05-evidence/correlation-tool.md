# Named-window read-only correlation tool

`backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs` replaces private hardcoded historical queries with an operator-only collector. It is not imported by the application and changes no endpoint, schema, deployment, session, notification, account or phone state. Database reads run in one repeatable-read, **READ ONLY** transaction with UTC, statement/lock timeouts and a final rollback. No credentials or service tokens are accepted on the command line. Output files are created mode 0600 with exclusive creation; existing evidence is not overwritten.

Usable collector code: `f38499267ae54ec5e661c668d3d0d11373e82d4b`. Parent integrates/publishes this scoped helper through the server receipt; no independent helper deployment occurs.

Run from `backend-logic` with the existing private environment file, after the coordinator has named the measurement window:

```bash
node --env-file=/private/backend.env scripts/mainAcceptanceCorrelationReadonly.mjs \
  --run W-A-part-1 \
  --start 2026-10-05T20:00:00Z --end 2026-10-05T20:10:00Z \
  --accounts 28,30 \
  --api-origin https://api.rorasocial.com \
  --expected-sha 6b88d0c3a341061a2e078bde50852f3663331330 \
  --out /private/W-A-part-1.json
```

The example is syntax, not a reserved test window. Supply actual bounds/source. Maximum window is two hours, accounts/controlled fixture IDs at most 20 each, and rows at most 500 per section by default (`--limit`, ceiling 2,000). Every section reports truncation or a sanitized SQLSTATE failure. Exit 0 means collection completed without detected requested-section incompleteness, **not acceptance**; exit 2 identifies incomplete/truncated collection, degraded or unexpected API source, or an unavailable requested external source. Exit 1 means invalid arguments/input, connection/output failure or another collection error; raw errors are deliberately not printed.

Optional input:

- `--api-deployment UUID --dispatcher-deployment UUID`: retained Railway HTTP and dispatcher aggregate logs. Credentials come from `RAILWAY_API_TOKEN`, falling back to the existing local `BUILD_RAILWAY_TOKEN`. No CLI config/session cache is opened by the tool. Queries are read-only GraphQL operations; no provider send or deploy operation exists.
- `--post-ids 3471,3472`: explicit controlled fixture IDs for moderation/audit correlation even after deletion. These example fixtures were already deleted; they are not permission to restore or recreate them.
- `--nse-file /private/recorder.json`: owner-supplied NSE recorder with `entries`. Only time, known APS fields and the specific details/picture-success outcome are retained. Names, body, attachment tags, tokens, arbitrary outcomes, file paths and recorder extras are discarded.

Output coverage and limits:

| Section | What it observes | What it cannot establish |
|---|---|---|
| Source/health | Current API `/health`, exact deployed SHA, three dependency statuses, expected-source match | Historical deployment source, dispatcher/embedding source, inference provider behavior or phone source |
| Operations/messages/events | Retained operation fingerprints, result IDs, message/event/delivery cardinality, attachment counts, timestamps | Missing expired/deleted receipts, exact HTTP-to-operation join, message content or no duplicate merely from equal text/count |
| Inbox | Current canonical unread totals, conversation versus other-event row counts; bounded-window conversation IDs/current unread/countLabel/ack state | Historical counters, authenticated presentation/identity, filter API results, signed-token actions or UI rendering; these require their actual API/device observations |
| Delivery/binding/session | Latest attempt/state/revision plus current account-attached installation rows and a session-live/same-account boolean | Historical detached intermediate row, detached account-null installation attribution, concurrent session safety from one snapshot, sound/wake/lock-screen display |
| Public-route HTTP | Allowlisted routes/statuses/times with query strings removed; session ID path segments replaced by the route template | Account attribution or exact event/action identity; Railway edge records do not carry these fields. Temporal association is explicitly inference. |
| Dispatcher/NSE | Deployment-wide aggregate counters; supplied recorder APS category/sound/interruption/badge and details/picture outcome | Requested APS from delivery rows (not retained there), independent phone recording, clean-install or sensory verdict |
| Publication/media/audit | Controlled/allowlisted post status; stage/media cleanup metadata; controlled post event/audit counts and tier | Storage byte absence, historical media after purge, real supplied-root actor identity from tier alone, normal second-viewer or device feedback |

Only accounts in the explicit allowlist are projected. Message rows are omitted when their thread has an outside participant; account-level inbox totals can still include other conversations but contain no outside account identity or private text. The script omits installation UUIDs, session refs, query strings, portal paths, raw errors/logs, media URLs/object keys, titles, names and bodies. It does not call inbox action RPCs or authenticated product routes. A current DB admin read is evidence collection, not proof of runtime/RLS authorization.

## Validation on 2026-10-05

The historical windows below validate the collector against retained known data. They do not repeat phone scenarios or reopen settled evidence.

- Unit safety tests: required bound/account validation, query/private-route stripping, NSE field stripping, read-only transaction ordering, per-section failure containment, capping/rollback and UTC/microsecond-preserving PostgreSQL timestamp parsing. Five tests pass.
- Historical burst 2026-10-04 **06:44:00Z–06:46:10Z**, accounts 28,30: six messages, six operation receipts, six inbox events, six delivery rows; two current bindings, two current account count rows, one window conversation; no truncation or SQL failure. Five provider-accepted deliveries plus one suppressed row reproduce the retained cardinality. This is not a new send.
- Historical operator window 2026-10-05 **18:48:00Z–18:51:00Z**, accounts 28,30 and controlled posts 3471/3472: 17 moderation events, 14 grouped operator-audit rows, two media-stage rows, one operation receipt; posts themselves absent as expected after existing cleanup. All 11 database sections observed without truncation/failure. This tool does not independently prove deleted bytes are absent.
- Full burst validation with existing local `BUILD_RAILWAY_TOKEN`: 61 API HTTP rows returned, 16 allowlisted; 85 API runtime rows returned, no selected dispatcher summary there; five dispatcher runtime rows, all five selected; five supplied NSE executions with categories n5, n6, n9, n9, n9plus. No source was truncated. The initial use of the old CLI config credential returned `Not Authorized`; lead identified the already configured working token and the rerun succeeded. No credential value is retained.
- API health independently returned 200/ok, Supabase/session/Redis healthy and deployed `6b88d0c3a341061a2e078bde50852f3663331330`. See the sanitized adjacent JSON for exact collection times.

The helper's direct `git fetch origin` was refused by SSH publickey. The lead owns connector-backed receipt refresh/publication and integration; no branch reset or dirty-source replacement was attempted. Helper reports through the lead only, with no phone operation, peer message, Main/V declaration or production mutation.
