# MAIN-B5 round 3: release steps draft (server)

This is a draft. The one release proposal (`release-proposal-round3.md`) is written at assembly on `server/main-batch5-r`. **Nothing here is applied or deployed.**

## Rollback targets (unchanged)

- **API:** Railway `446995f5` (`52412cee`).
- **Website:** Vercel `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`.
- **Never redeploy** `79b56524` or `4d2327da`.

## Database (apply under the owner's grant, before the API)

| Step | File | sha256 | Sensitivity | Risk | Rollback |
|---|---|---|---|---|---|
| D11 | `backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql` | `ca604eb954c7bd98dea83d3e8fc4877df8d0e3f9332110dd61eb7d1ef7c84918` | **Low.** Widens one CHECK on `inbox_events`. Pre-approved under E3 (implements B1). | No row is read or rewritten. `ALTER TABLE … DROP/ADD CONSTRAINT` validates existing rows under a brief exclusive lock on `inbox_events`. Idempotent. | `…event.rollback.sql`, sha256 `5afba3a75830fe489091b483279a009319cc26b4f23ed8015401ed7c8b3c7ba6`. It refuses while any `verse_join_accepted` row exists. It is not needed to roll the API back. |

**Verify after D11** (read-only):
- `pg_get_constraintdef` of `inbox_events_valid_event_type` contains `'verse_join_accepted'` **and** still contains `'direct_message_received'` and every earlier value;
- `verse_join_requests` is unchanged.

There is no new table, so no D-066 read applies.

## Order (explicit)

1. **D11** (the database), then the read-only verification above.
2. **The API** (Railway), from the round-3 R. If the API were deployed before D11, an Accept would still make the member, but the requester's `verse_join_accepted` notice would be refused by the CHECK. That is logged and lost, never retried. So D11 goes first.
3. **The website** (Vercel), from the same R. It carries android's client for the new contracts. The old client keeps working against the new API: the new fields are additive, `approve`/`decline` are unchanged, and only the label text and the notice type are new.

## Backend

The API is deployed **only because the backend changed** in round 3 (`backend-logic` differs from the deployed `52412cee`: join requests, card identity, notification identity, the own-description rule). It is deployed from the round-3 R, after D11. If assembly finds `backend-logic`, `shared` and `infra` equal to `52412cee`'s, there is no API step. Probes:
- `GET /rora/main/verses/:id/join-request` (signed in) answers `joinState`;
- `GET /rora/main/verses/engagement?ids=1` items carry `identity`.

## Items for the owner's decision (not in the recorded answers; not done)

- **O1, adult message-setting default** (with the owner; C1 stays the default, and no alternative is built): 36 of 43 accounts store `privacy.directMessagePolicy = friends` and 2 are unset (treated as friends only by privacy repair A01–A10). Profile share (B5-3.06.2) therefore greys most strangers ("Can't receive"). Changing stored settings or the unset default would be a data and privacy change. It is not proposed unless the owner asks.
