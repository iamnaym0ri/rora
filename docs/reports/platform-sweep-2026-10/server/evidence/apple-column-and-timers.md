# Apple revocation column (O-15) and legal timers (F3): owner grant 31 Oct 2026

- **Grant:** the owner grant of 31 Oct 2026 for the Apple revocation column, the legal timers' node path and the release-2.1 findings message, plus the owner's decision on the A stop (31 Oct).
- **Live R:** `85b10e22ccc7936024b58d116487b95e304f324a` (release-verified #1591).
- **Host:** rora-Server, owner's direct operator session. All times are UTC.

| Part | Result |
|---|---|
| A. Apple column | **STOPPED at step 1 (22:40:42Z).** `anon` and `authenticated` hold table-level SELECT on `public.oauth_identities`, so the grant's stop rule fired. Nothing applied. By owner decision, this moves to release 2.1 as migration 21. |
| B. Legal timers | **Fixed.** Both services exit 0 (22:52:43–44Z). The node path in both env files now points at node v22.23.2. |
| Mail | No mail key on the host, none added. No alert was due, so no mail was attempted. |
| C. Findings message | Posted after this receipt; the message number is in the owner report. |

## A. Apple revocation column: stopped at step 1

### The file
`backend-logic/scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql`, sha256 `9671efd9ea625b264d760b21603938e3738901945c02269b24f3cb8905f56100`. This equals the grant, both in the git archive of R and in `git show 85b10e22:<path> | sha256sum`. The file was not run.

### Step 1 reads (22:40:42Z)
- **Method:** catalog only, on the privileged backend connection inside `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` (`transaction_read_only = on`), then rolled back. No row of the table was read.
- **Queries:**
  - `pg_class.relrowsecurity` / `relforcerowsecurity` / `relacl`;
  - `aclexplode()` over the table ACL and every column ACL;
  - `has_table_privilege` / `has_any_column_privilege` for `anon` and `authenticated`;
  - `pg_policies`;
  - `pg_attribute`.

| | |
|---|---|
| RLS | enabled, not forced; owner `postgres` |
| Table ACL | `{postgres=arwdDxtm/postgres,anon=rm/postgres,authenticated=rdm/postgres,service_role=arwdDxtm/postgres}` |
| `anon`, table level | **SELECT**, MAINTAIN (grantor postgres, not grantable) |
| `authenticated`, table level | **SELECT**, DELETE, MAINTAIN (grantor postgres, not grantable) |
| PUBLIC | none |
| Column-level ACLs | none on any column |
| Effective, `anon` | SELECT true; INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER false; any-column SELECT true |
| Effective, `authenticated` | SELECT true, DELETE true; INSERT, UPDATE, TRUNCATE, REFERENCES and TRIGGER false; any-column SELECT true |
| Policies | `owner_select` (PERMISSIVE, `{authenticated}`, SELECT, `user_id = get_app_user_id()`); `owner_delete` (PERMISSIVE, `{authenticated}`, DELETE, same qual). None for `anon`, so `anon` sees no rows. |
| Columns | `id, user_id, provider, provider_user_id, email, created_at, email_enc, email_bidx` |
| `provider_refresh_token_enc` | **absent** |
| `GET https://api.rorasocial.com/rora/main/auth/providers` (22:40:45Z) | 200, `cache-control: no-store, max-age=0`, google true, discord true, **apple false** |

### Stop
The grant's step-1 rule: "Stop if anon or authenticated holds SELECT on the table: the new column would be client-readable. Report and change nothing."

Both roles hold SELECT. If the column were added, a signed-in `authenticated` session would read its own row's sealed token through `owner_select`.

Nothing was applied, and no other SQL ran. Apple stays unavailable everywhere it could be offered.

There were also code reads (no SQL):
- `rora-frontend/src` and `rora-admin-portal/src` contain no `@supabase/supabase-js` client.
- In R's backend source, `request.jwt.claims` is set for the `authenticated` role only inside the proof scripts' own transactions. No client is issued such a token.

Those reads describe today's exposure; they did not change the stop.

### Owner decision (31 Oct)
Option 1 goes into release 2.1 as **migration 21**, which the relay server writes. It must:
1. prove nothing uses `anon` or `authenticated` on `public.oauth_identities`;
2. `REVOKE ALL` on that table from `anon` and `authenticated`, leaving `service_role` unchanged;
3. then add the TRACK_B Apple column (`9671efd9`);
4. come with a disposable-Postgres proof and a paired rollback.

The owner approved applying it in the 2.1 grant, after the iMac's review.

## B. Legal timers (F3)

### Reads

| | `rora-legal-case-watch` | `rora-privacy-delivery-expiry` |
|---|---|---|
| Units | `~/.config/systemd/user/rora-legal-case-watch.{service,timer}`; timer every 5 min, enabled | `~/.config/systemd/user/rora-privacy-delivery-expiry.{service,timer}`; timer every 15 min, enabled |
| Env line | `EnvironmentFile=%h/.config/rora/legal-case-watch.env` | `EnvironmentFile=%h/.config/rora/privacy-delivery-expiry.env` |
| Start line | `ExecStart=/usr/bin/flock -n %h/.local/share/rora/legal-cases/watch.lock /bin/sh -c 'exec "$RORA_NODE_BINARY" "$RORA_RELEASE_CHECKOUT/backend-logic/scripts/watchLegalCases.mjs"'`, `WorkingDirectory=%h/projects/rora/backend-logic` | `ExecStart=/usr/bin/env node ${RORA_RELEASE_CHECKOUT}/backend-logic/scripts/expirePrivacyDeliveries.mjs %h/.local/share/rora/privacy-cases` |
| Node path named | `RORA_NODE_BINARY=/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/node22-bin/node` | no `RORA_NODE_BINARY` line; node is found through `PATH=/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/node22-bin:/usr/bin:/bin` |
| Env file | mode 600, 5 lines, names `RORA_RELEASE_CHECKOUT RORA_NODE_BINARY RORA_LEGAL_CASE_DIRECTORY RORA_LEGAL_ALERT_SEND RORA_LEGAL_ALERT_TO` | mode 600, 2 lines, names `RORA_RELEASE_CHECKOUT PATH` |
| State before | `Result=exit-code`, `ExecMainStatus=127` (last at 22:51:19Z) | `Result=exit-code`, `ExecMainStatus=127` (last at 22:45:19Z); log: `/usr/bin/env: 'node': No such file or directory` |

#### Node versions
- The directory `/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07` no longer exists.
- `command -v node` is `/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node`, v24.14.1.
- R's `backend-logic/package.json` has `engines.node` `"22.x"`; the root `package.json` has no engines. v24.14.1 does not meet that requirement.
- Two node 22.x binaries exist on the host:
  - `/home/iamnaym0ri/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin/node` (v22.23.2, a regular file owned by the operator user, from `npx node@22`);
  - `/usr/lib/code-server/lib/node` (v22.22.1, bundled with code-server).
- I chose the first: the newest 22.x, owned by the operator user, and not tied to another application's upgrades.
- **Caveat:** it lives in npm's npx cache, so clearing that cache would break both timers the same way the deleted `.codex` directory did. A dedicated node 22 install, such as `nvm install 22`, is left for the owner to decide.

#### Failure history
- The oldest retained user journal entry is 2026-10-13 16:02:26Z.
- Each unit's first retained run already fails with 127 (watch 2026-10-13 17:21:32Z, expiry 17:22:32Z), and no successful run appears anywhere in the retained journal.
- So both timers have failed since **at least 13 Oct**. This corrects "about 16 Oct" in F3 of `release-2-application.md`.

#### Code run by the timers
- The timers run the checkout `~/projects/rora` (`3bec2537`, 2026-09-26), not R. `watchLegalCases.mjs`, `expirePrivacyDeliveries.mjs`, `shared/legalCaseAlerts.js`, `roraArch/services/emailSender.js` and `roraArch/contracts/systemSettings.js` are byte-identical to R.
- I read both scripts before running them:
  - `expirePrivacyDeliveries.mjs` makes no network or mail call ("No network, mail, raw evidence deletion, or recursive traversal").
  - `watchLegalCases.mjs` alerts only `RORA_LEGAL_ALERT_TO`, which is `rora-contact@rorasocial.com` (`RORA_LEGAL_ALERT_SEND=true`), and never a user.

### Fix (22:52:35Z)
One line changed per file. Both files are still mode 600, with unchanged line counts (5 and 2), and no other line changed. Pre-change copies are kept on the server (mode 700 directory). The unit files are unchanged.

```
~/.config/rora/legal-case-watch.env
-RORA_NODE_BINARY=/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/node22-bin/node
+RORA_NODE_BINARY=/home/iamnaym0ri/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin/node

~/.config/rora/privacy-delivery-expiry.env
-PATH=/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/node22-bin:/usr/bin:/bin
+PATH=/home/iamnaym0ri/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin:/usr/bin:/bin
```

The grant asked for `RORA_NODE_BINARY` in both env files. The privacy-expiry file has no such line, and its unit never reads one (`/usr/bin/env node`), so an added `RORA_NODE_BINARY` would have changed nothing. Following the owner's decision ("fix the node path in both timer env files"), I changed that file's node path where it lives: the node directory in its `PATH` line, with `/usr/bin:/bin` kept.

### Run (each started once)

| Service | Started | Exit | Result | Last log lines |
|---|---|---|---|---|
| `rora-legal-case-watch.service` | 22:52:43Z | `systemctl --user start` 0, `ExecMainStatus=0` | `success` | `INFO: Legal deadline check complete` `active: 0, emitted: 0, failed: 0, removedIndexes: 0`, `context: "legalCase.watch"`; `Finished rora-legal-case-watch.service` |
| `rora-privacy-delivery-expiry.service` | 22:52:44Z | `systemctl --user start` 0, `ExecMainStatus=0` | `success` | `INFO: Prepared response expiry checked` `counts: {examined: 0, expired: 0, skipped: 0, failed: 0}`, `context: "privacy.delivery.expiry"`; `Finished rora-privacy-delivery-expiry.service` |

- The legal watch also logged `INFO: Supabase client initialized` (`keyType: "service_role"`). Its host line is not reproduced here.
- No alert was due (`active: 0`), so no mail was attempted, and no mail was sent to anyone.
- Both timers then resumed on their own schedule (next legal watch at 22:57:43Z, next expiry at 23:07:44Z).

### Mail settings (names only)
- **What sends mail:** only the legal watch: `shared/legalCaseAlerts.js` calls `sendTransactionalEmail` in `roraArch/services/emailSender.js`. The privacy-expiry job sends none.
- **Switch and recipient:** `RORA_LEGAL_ALERT_SEND` and `RORA_LEGAL_ALERT_TO`, in `~/.config/rora/legal-case-watch.env`.
- **Mode:** `system_settings` key `email_sender_mode` in the database is read first, through the service role, at alert time. The env fallback is `EMAIL_SENDER_MODE`, and the default is `log`. Mail is sent only in `resend` mode; `log` mode refuses with `email_sender_not_configured`.
- **Credentials, read from the process environment:**
  - `RESEND_API_KEY`;
  - `EMAIL_FROM_ADDRESS`.
- **How the environment is loaded:**
  - the unit line `EnvironmentFile=%h/.config/rora/legal-case-watch.env`;
  - `dotenv.config()` in `shared/db.js`, which runs at start-up with `WorkingDirectory=%h/projects/rora/backend-logic`, so it reads `~/projects/rora/backend-logic/.env`. Dotenv does not override names already set by the unit.
- **Present now:** neither file holds `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS` or `EMAIL_SENDER_MODE`. No key was added.
- **Effect:** until a key is placed, a due alert fails with `email_sender_not_configured`, and that run exits 1 without sending.
- **For the owner's dedicated key:** `~/.config/rora/legal-case-watch.env` (mode 600) is the file the unit loads. The database value of `email_sender_mode` was not read, because no SQL beyond A's reads was authorized. If it is not `resend`, that file also needs `EMAIL_SENDER_MODE`.

## Not done
- No SQL beyond A's step-1 catalog reads.
- No Railway or Vercel variable or secret read, set or changed.
- No deploy, no code or unit edit, no change to `main` or `prod-pin`, no legal activation, no phone action.
- No email of any kind.
