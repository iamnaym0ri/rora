# `auth.*` Continuity Decisions — closing the 22 `REVIEW_REQUIRED` tables

**Date:** 2026-08-31 (pre-activation closure)
**Lane:** Opus. `infra/standby/database-replication-manifest.yaml` is Codex-owned,
so this appendix records the decisions and
`HARDENING-CROSS-LANE-REQUESTS.md` carries the request to apply them.

**Outcome: `REVIEW_REQUIRED` auth tables = 0. No activation blocker.**

All 22 are classified **`LOCAL_SUPABASE_INTERNAL`** — GoTrue-owned state that the
local Supabase stack manages for itself and that must **not** flow through logical
replication.

---

## Why, in one line

Rora does not use Supabase Auth. It authenticates with Passport and
`express-session`, stores sessions in `public.session` via `connect-pg-simple`,
and its user identities are integer-keyed rows in its own tables. The `auth`
schema is present because Supabase ships it, and it is empty on both sides.

---

## The evidence

Five independent checks, each of which would on its own have made this decision
provisional, and which together make it settled.

### 1. Every one of the 22 tables is empty — on both sides

Self-hosted, `pg_stat_all_tables` across the whole `auth` schema:

```
audit_log_entries 0   custom_oauth_providers 0   flow_state 0   identities 0
instances 0   mfa_amr_claims 0   mfa_challenges 0   mfa_factors 0
oauth_authorizations 0   oauth_client_states 0   oauth_clients 0
oauth_consents 0   one_time_tokens 0   refresh_tokens 0   saml_providers 0
saml_relay_states 0   sessions 0   sso_domains 0   sso_providers 0
users 0   webauthn_challenges 0   webauthn_credentials 0
```

Managed, via the Auth admin API (direct PostgreSQL is unreachable over IPv4 — see
the closure report):

```
GET https://tsghhaohnxlbdsrawsbc.supabase.co/auth/v1/admin/users  ->  HTTP 200
managed auth.users total: 0
```

`auth.schema_migrations` holds 76 rows. It is GoTrue's own migration ledger, is
not one of the 22, and must stay local — it describes the local service's schema
version, and replicating it would make the standby lie about its own state.

### 2. Rora's authentication stack is its own

| Concern | What Rora actually uses |
|---|---|
| Login | `passport` — `roraArch/services/passportSetup.js`, `oauthContracts.js` |
| Sessions | `express-session` + `connect-pg-simple`, table `public.session` |
| Identity | integer-keyed application rows, not `auth.users` UUIDs |

A tree-wide search found **zero** references to `auth.identities`,
`auth.sessions`, `auth.refresh_tokens`, `GoTrue`, `signInWith`, `signUp(`,
`getUser(`, `admin.createUser` or `/auth/v1/` anywhere in application code.

### 3. The single `supabase.auth` call site is dead code

`backend-logic/verseArch/verseModel.js:3710`, inside a display-name lookup:

```js
const { data } = await supabase.from("verse_sub_accounts")
  .select("profiledata").eq("user_id", ownerUserId).limit(1).maybeSingle();
if (error || !data) {
  // Fallback to auth.users raw_user_meta_data
  const { data: authUser } = await supabase.auth.admin.getUserById(ownerUserId);
```

It cannot succeed, for two independent reasons, and both were measured rather
than reasoned about:

- **It is unreachable.** `verse_sub_accounts` has **109 rows, 109 with
  `profiledata`** — the primary path answers for every row, so the fallback is
  never taken.
- **It would fail if it were reached.** `ownerUserId` is a Rora integer id;
  `auth.users.id` is `uuid`. Asking the managed admin API directly:

  ```
  GET /auth/v1/admin/users/28  ->  HTTP 404
  {"error_code":"validation_failed","msg":"user_id must be an UUID"}
  ```

So the one line in the codebase that mentions Supabase Auth has never returned a
value and could not. It is worth deleting, but that is a code-cleanliness item,
not a continuity one.

### 4. The database schema does not depend on `auth` either

This is the check that would have overturned the decision. The standard Supabase
pattern is RLS policies keyed on `auth.uid()`, which would make the `auth` schema
load-bearing even with zero rows.

```
public RLS policies total                     162
  ... referencing auth.uid()                    0
  ... referencing auth.jwt()                    0
  ... referencing auth.role()                   0
foreign keys from public.* into auth.*          0
```

**Zero of 162.** Rora's row-level security is built on its own predicates, and no
table in `public` has a foreign key into `auth`. Dropping the entire `auth`
schema would not break a single constraint or policy in the application.

### 5. The local GoTrue owns this schema and is healthy

`supabase-auth` is `Up 26 hours (healthy)`. It manages its own tables through its
own migrations. Replicating rows into them from another GoTrue instance is not a
supported operation and would put the local service's data at odds with the
migration state it believes it is at.

---

## The 22 decisions

| Table | Classification | Note |
|---|---|---|
| `auth.users` | `LOCAL_SUPABASE_INTERNAL` | 0 rows both sides; Rora identity is elsewhere |
| `auth.identities` | `LOCAL_SUPABASE_INTERNAL` | OAuth identity linking is Passport's, not GoTrue's |
| `auth.sessions` | `LOCAL_SUPABASE_INTERNAL` | sessions live in `public.session` |
| `auth.refresh_tokens` | `LOCAL_SUPABASE_INTERNAL` | no GoTrue token lifecycle in use |
| `auth.instances` | `LOCAL_SUPABASE_INTERNAL` | single-instance GoTrue bookkeeping |
| `auth.audit_log_entries` | `LOCAL_SUPABASE_INTERNAL` | GoTrue's own audit trail; local to each instance |
| `auth.flow_state` | `LOCAL_SUPABASE_INTERNAL` | PKCE flow state; ephemeral by design |
| `auth.one_time_tokens` | `LOCAL_SUPABASE_INTERNAL` | ephemeral; replicating would be a security regression |
| `auth.mfa_factors` | `LOCAL_SUPABASE_INTERNAL` | Rora's 2FA is its own — see the settings-repair phase |
| `auth.mfa_challenges` | `LOCAL_SUPABASE_INTERNAL` | ephemeral MFA challenge state |
| `auth.mfa_amr_claims` | `LOCAL_SUPABASE_INTERNAL` | GoTrue session claim detail |
| `auth.oauth_clients` | `LOCAL_SUPABASE_INTERNAL` | Rora's OAuth clients are Passport strategy config |
| `auth.oauth_authorizations` | `LOCAL_SUPABASE_INTERNAL` | unused authorisation-code state |
| `auth.oauth_client_states` | `LOCAL_SUPABASE_INTERNAL` | ephemeral OAuth state |
| `auth.oauth_consents` | `LOCAL_SUPABASE_INTERNAL` | no GoTrue consent surface in Rora |
| `auth.custom_oauth_providers` | `LOCAL_SUPABASE_INTERNAL` | providers are configured in Passport |
| `auth.saml_providers` | `LOCAL_SUPABASE_INTERNAL` | SAML is not offered by Rora |
| `auth.saml_relay_states` | `LOCAL_SUPABASE_INTERNAL` | as above |
| `auth.sso_providers` | `LOCAL_SUPABASE_INTERNAL` | SSO is not offered by Rora |
| `auth.sso_domains` | `LOCAL_SUPABASE_INTERNAL` | as above |
| `auth.webauthn_credentials` | `LOCAL_SUPABASE_INTERNAL` | WebAuthn is not offered by Rora |
| `auth.webauthn_challenges` | `LOCAL_SUPABASE_INTERNAL` | as above |

**Not** `NOT_USED_BY_RORA`, although that is also true. `LOCAL_SUPABASE_INTERNAL`
is the more accurate and more useful label: it says both *Rora does not read this*
and *the local Supabase stack owns it and must keep owning it*, which is the fact
that determines the replication decision. A future reader who sees only
"not used" might reasonably conclude it is safe to replicate. It is not.

---

## What this means for failover

Nothing. Authentication continuity after promotion depends on:

- `public.session` — carried by the application publication like any other table;
- the Passport strategy configuration — environment variables and code, present
  wherever the backend runs;
- Rora's own user rows — carried by the publication.

None of that is in the `auth` schema. A promoted standby authenticates users the
same way the primary does, because the mechanism was never Supabase Auth.

## When to re-open this decision

Any of these should return the affected tables to `REVIEW_REQUIRED`:

1. `supabase.auth.*` appears in application code for anything other than the dead
   fallback above — in particular `signInWithPassword`, `signInWithOAuth`,
   `admin.createUser`, or `getUser`.
2. A `public` RLS policy starts referencing `auth.uid()`, `auth.jwt()` or
   `auth.role()`. The count is 0 of 162 today; `scripts/standby/check-schema-drift.sh`
   is the natural place to assert it stays 0.
3. `auth.users` becomes non-empty on the managed side. The admin-API check in this
   document is one line and belongs in the standby preflight.
4. Rora adopts Supabase Auth for a new surface — SSO or WebAuthn are the likely
   candidates, and both are currently unoffered.

Suggested continuous assertion, cheap enough to run in preflight:

```sql
select count(*) from pg_policies
 where schemaname = 'public'
   and (qual::text like '%auth.uid()%' or with_check::text like '%auth.uid()%');
-- expect 0
```
