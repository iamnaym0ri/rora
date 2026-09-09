# Admin portal — data handling review

**Date:** 7 September 2026
**Purpose:** to let someone decide whether the privacy policy needs changing
**Covers:** the admin portal refinement (R0–R7, `cd61599c`…`c3ebf05c`) and the Platform Audience feature (`df2c4392`…`fd9412fb`)
**Written by:** the engineer who made the changes. It is a description of the system, not a legal opinion.

---

## The short version

**One new store of data was created:** `platform_audience_daily` — one row per
day of aggregate counts. It holds no user identifiers of any kind.

**No new personal data is collected from users.** No new column was added to any
user table. No tracking, no event log, no client-side telemetry was introduced.
Every input to the new feature is a field that already existed and is read
without being written.

**The parts of the portal that do handle personal data are almost all
pre-existing** — moderation queues, user search, the audit log. This pass
changed how they are *presented* and *searched*, not what they hold. Three of
those pre-existing behaviours are flagged below because a policy reviewer should
see them whether or not they are new.

The section most likely to need policy attention is **§5**.

---

## 1. What the admin portal handles

The portal is the internal surface used by moderators, admins and root operators.
Three tiers, with `mod` the lowest.

### 1.1 End-user personal data it reads

| Data | Where it appears | Minimum tier | New? |
|---|---|---|---|
| Username | queue, reports, appeals, user search, audit | `mod` | no |
| **Email address** | user search results — **displayed in the browser** | `mod` | no (search extended in R5) |
| Account id and signup date | user search, user detail | `mod` | no |
| Date of birth | not displayed; used to compute an age band | — | no (field is new, from separate in-flight work) |
| User-authored content | review queue, content detail, reports, appeals | `mod` | no |
| Reports a user has made or received | reports, user detail | `mod` | no |
| Moderation history, bans, restrictions | user detail | `mod` | no |
| Bug reports and feedback the user submitted | those screens | `admin` | no |
| Appeal text the user wrote | appeals | `mod` | no |

### 1.2 Operator data it records

Every privileged action writes a row to `privilege_audit_log` containing the
**operator's** account id, tier, the action, the target type and id, a payload
describing the action, the session id, and the **operator's IP address**.

This is a record of staff activity, not of end users — though the `targetId` of
such a row will often be an end user's account id.

---

## 2. What the Platform Audience feature added

### 2.1 The one new store

`platform_audience_daily`, applied to production on 7 September 2026. One row per
UTC day:

| Column | Contents |
|---|---|
| `day` | the date |
| `new_users`, `total_users` | integers |
| `active_users`, `returning_users`, `inactive_users` | integers, or `null` where not measurable |
| `activity_recorded`, `inactive_window_days` | how the row was measured |
| `average_age`, `median_age`, `age_coverage` | aggregate figures |
| `age_bands` | a histogram, e.g. `{"18_24": 6120, "25_34": 5980}` |
| `computed_at` | timestamp |

**There is no user id, no session id, no email, no IP and no free text anywhere
in this table.** It cannot be joined to an individual, because it contains
nothing to join on.

Current contents: 365 rows, `2025-09-08` to `2026-09-07`.

### 2.2 What it reads, and does not write

| Source | Fields | Access |
|---|---|---|
| `rora` (accounts) | `id`, `created_at`, `birth_date` | **read only** |
| `session` (session store) | `sess.user.id`, `sess.lastActivity`, `expire` | **read only** |

Audited: the entire feature contains **one** database write — the upsert to its
own table. `rora` and `session` are never written, altered or deleted by it.

### 2.3 Why there is deliberately no per-user activity log

The obvious way to compute "returning" and "inactive" would have been a table of
`(user_id, day)` rows. That was rejected. It would have been a **new store of
personal data** with its own retention and erasure obligations, created while
account-deletion and legal-retention work is in flight. Daily aggregate counts
answer the same questions and carry none of that.

The cost of that choice is that activity can only be captured while the session
store still holds it — which is why the nightly job exists and why days before
it started show as unmeasured rather than as zero.

### 2.4 Age data

Age is computed from `birth_date`, which exists because the platform enforces a
minimum age of 16. The feature:

* reads only the date, never alongside a name or id;
* stores only a mean, a median and a band histogram;
* reports **coverage** — the share of accounts with a usable birthday — so the
  average is never presented as describing everyone.

Coverage is currently **0%**: no account has a recorded birth date yet, so the
panel shows no average at all.

---

## 3. What is transmitted, and to whom

| Destination | What goes there | New? |
|---|---|---|
| The operator's browser | everything in §1.1 they are authorised to see, including **email addresses** in user search | no |
| The privileged live stream (R6) | emergency state, automation posture, an open-run **count**, a run id. Verified: no personal data, and the stream **persists nothing** — its registries are in memory and vanish on restart | new mechanism, no new data |
| Transparency report export | aggregate moderation counts, downloadable as a file | no |
| External model providers | operational telemetry for the observer, numerically redacted before sending. **This file is currently being changed by other in-flight work and is outside this review** | no |

No third party receives anything as a result of this pass.

---

## 4. Retention and erasure

| Store | Retention | On account erasure |
|---|---|---|
| `platform_audience_daily` | indefinite (aggregates) | unaffected — holds no identifiers |
| `privilege_audit_log` | **no pruning job found** — appears indefinite | a deletion is itself recorded |
| `session` | rolling 30 days, pruned every 15 minutes | session rows are removed |
| User content in moderation views | as the underlying content | follows the content |

**Point for the reviewer:** when a user is erased, the historical daily counts
still include them — a signup on 25 March remains one of that day's signups
forever. This is deliberate and is how aggregate statistics normally work, but
it is worth a conscious decision rather than an assumption, because it means
some trace of an erased account persists in a form that cannot be unpicked.

---

## 5. Things a policy reviewer should look at

Ordered by how likely they are to need a policy change. **None of the first three
was introduced by this pass** — they are pre-existing behaviours that a review
should see regardless.

### 5.1 Moderators can search and see end-user email addresses

`/users/search` returns `email` to the browser and the panel displays it.
The gate is `view_user_history`, which is **`mod`** — the lowest privileged tier.

R5 made this search more capable: email matching is `contains`, so a partial
string finds accounts. That was a usability repair to a search that could not
find people, but it does mean a moderator can search by fragments of an email.

Verified: `email` is returned in exactly one response — `/users/search` — and
rendered at `rora-admin-portal/src/screens/UsersScreen.jsx:125`. It is not
returned by the user-detail endpoint or by any other surface.

*Question:* does the policy describe staff access to email addresses, and is
`mod` the right floor for it?

### 5.2 The privileged audit log has no retention limit I could find

It records operator id, tier, IP, action, target and payload for every
privileged action, and I found no pruning job. The IP recorded is the
**operator's**, so this is chiefly staff data — but `targetId` frequently
identifies an end user, so the log is also a long-lived record of which users
were acted upon and when.

*Question:* should this log have a stated retention period?

### 5.3 Operator-written notes about users

`user_case_notes` exists in production and holds:

```
id, user_id, author_account_id, author_username, author_tier,
body, pinned, created_at, edited_at
```

`body` is **free text written by a staff member about an identified user**, and
the row names both the subject and the author. Writable and readable at `mod`
tier (`add_user_case_note`, `view_user_case_notes`). Currently **0 rows** — the
feature exists but has not been used.

*Questions:* is this covered by the policy; is it disclosable to the user on a
subject-access request; and does account erasure remove it? I did not verify the
erasure path for this table, and it is worth checking before the feature is used
in anger.

### 5.4 Aggregate age statistics — new

The panel will show an age distribution once birthdays populate. Today coverage
is 0%.

*Question:* does the policy cover using date of birth for aggregate analytics, as
distinct from the age-verification purpose it was collected for? This is the one
genuinely **new use of an existing field** in this pass, and it is the item I
would put in front of a reviewer first.

### 5.5 Small-number disclosure — new, and easy to pre-empt

At the current scale (40 accounts) a daily count of 1 is effectively about one
person, and an age band containing 1 account is one person's age bracket. The
table holds no ids, so nothing can be joined to it — but the figures are close
to individuals.

*Mitigation available:* suppress band counts below a threshold, showing "fewer
than 5" instead of an exact number. This is a small change and I can make it if
the reviewer wants it. **Not currently implemented.**

---

## 6. What this pass did *not* change

For the avoidance of doubt, and because it narrows what needs re-reviewing:

* no new column on any user table;
* no new personal data collected from users;
* no tracking, analytics events or client-side telemetry;
* no new third-party recipient;
* no change to what user content moderators can see;
* no change to any tier's permissions **except** the addition of
  `view_platform_audience` (admin and above, read-only, aggregate figures only);
* the command palette added in R5 deliberately keeps **no** history — no recent
  searches, nothing in `localStorage`, nothing in the URL — so an operator
  investigating a specific user leaves no client-side trace;
* viewing the Audience page records nothing.

---

## 7. Where to verify any of this

| Claim | Where to check |
|---|---|
| The audience table's contents | `backend-logic/scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql` |
| That it holds no identifiers | the schema above; `roraArch/models/audienceDailyModel.js` |
| That it reads without writing | one `.upsert` in the whole feature — `grep -n "upsert\|insert\|update" roraArch/models/audienceDailyModel.js` |
| Email in user search | `privilegeRouter.js` `USER_SEARCH_COLUMNS`; `rora-admin-portal/src/screens/UsersScreen.jsx:125` |
| Tier floors | `moderationArch/privilege/privilegePolicyGate.js` |
| Audit log contents | `moderationArch/privilege/privilegeAuditService.js` |
| The stream carries no personal data | `moderationArch/privilege/privStreamWatcher.js`, the three `data:` payloads |
| The palette stores nothing | `rora-admin-portal/src/components/CommandPalette.jsx`, and `verify-r5.mjs` checks R5-P10 / R5-A4 |

The full engineering record is in
`docs/reports/admin-portal-repair-2026-09-06/` — the completion report, the
finding-by-finding closure register, and the audience feature's own document.

---

## 8. Summary for the decision

If the privacy policy already covers **staff access to accounts and content for
moderation**, then the only genuinely new thing here is **§5.4** — using date of
birth for aggregate age statistics rather than only for age verification.

Everything else new is aggregate, identifier-free and derived from data you
already hold. The other items in §5 are pre-existing and surfaced here because a
review is the right moment to see them.
