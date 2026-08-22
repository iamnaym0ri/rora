# F3 — `verse_chat_channels`: the consumer recon, and why it is worse than it looked

Held, not repaired, per §3.3 and the owner's instruction. This is the recon the
35 got.

## The policy

```sql
[SELECT] verse_chat_channels_select_member   -- roles: {public}
USING ( EXISTS (SELECT 1 FROM verses v
                 WHERE v.verse_id = verse_chat_channels.verse_id
                   AND v.owner_user_id = get_app_user_id())
        OR read_policy <> 'owner' )
```

## What the live data does to it

| `read_policy` | channels | verses |
|---|---:|---:|
| `members` | 123 | 16 |
| `mod` | 2 | 1 |
| `owner` | **0** | 0 |

**The literal the policy compares against does not exist in the data.** No row
anywhere has `read_policy = 'owner'`, so `read_policy <> 'owner'` is TRUE for
every one of the 125 rows and the SELECT policy is, in effect, `USING (true)`
for every role including `anon`. The owner branch never has to be reached.

The value the leak keys on is spelled `members`. The policy reads the column
that says *members only* and then serves the row to everyone.

Measured from outside with the browser key: **HTTP 206, 125 rows.**

## What is actually exposed

| Verse visibility | channels |
|---|---:|
| `invite_only` | **95** |
| `unlisted` | **23** |
| `public` | 7 |

118 of 125 channels belong to Verses that are explicitly not public. Each row
carries `verse_id`, `slug`, `name`, `kind`, `topic`, `write_policy`,
`read_policy`, `posting_mode`, `status` and `pinned_message_ids` — the shape and
subject matter of private Verses, though not their messages
(`verse_chat_messages` is correctly gated and returns nothing to anon).

## Every read path, and the role it connects as

Every access site is `supabase.from("verse_chat_channels")` through
`backend-logic/shared/db.js`, i.e. `service_role`, which is `BYPASSRLS`:

| File | Purpose |
|---|---|
| `verseArch/verseModel.js` (×7: 3674, 3696, 3709, 3720, 4070, 4147, 4311) | Channel CRUD and soft-archive |
| `verseArch/verseService.js` (×3: 16032, 16980, 19040) | Room/channel listing and hydration |
| `verseArch/moderationRoutes.js:360` | Moderation target resolution |
| `verseArch/services/verseModerationService.js:142` | Same |
| `verseArch/services/verseAnalyticsService.js:91` | Counts |
| `verseArch/services/recipeInstanceService.js:320` | Recipe instance binding |
| `verseArch/resourcePacks/resourcePackModel.js:177` | Resource pack placement |
| `verseArch/resources/verseResourceModel.js:377` | Resource placement |
| `verseArch/operationalTelemetry/operationalMetricSources.js:167` | Telemetry source name |

**Zero browser read paths.** `rora-frontend`'s single Supabase client subscribes
only to the five realtime tables; channels reach the browser through backend
HTTP routes, which are already authorized by the Command Panel's own model.

**No database function, view or trigger reads it, and it is not in any realtime
publication.**

## What a correct membership test looks like

The sibling table already has the right shape —
`verse_chat_rooms.verse_members_read_public_rooms` tests
`verse_memberships` for an active row. Applied here, and widened to respect the
`read_policy` vocabulary that actually exists:

```sql
USING (
  EXISTS (SELECT 1 FROM verses v
           WHERE v.verse_id = verse_chat_channels.verse_id
             AND v.owner_user_id = get_app_user_id())
  OR (read_policy IN ('members', 'mod')
      AND is_active_verse_member(verse_chat_channels.verse_id, get_app_user_id()))
)
```

**Use `is_active_verse_member()`, not an inline sub-select on
`verse_memberships`.** That is not a style preference — it is the lesson of F4.
`verse_chat_rooms` and `verse_chat_room_members` each inline sub-select the
other, and the pair now fails `42P17 infinite recursion` for every non-`BYPASSRLS`
role. `verse_memberships`' own SELECT policy avoids the same fate by calling the
`SECURITY DEFINER` helper `is_active_verse_member`, which does not re-enter RLS.
Copying the rooms policy verbatim is the one obvious fix that reintroduces the
recursion.

Note also that `mod` would need a decision: if a `mod`-read channel should be
visible only to moderators, the test needs the role too, and
`verse_memberships.role` is the DB-closed `owner|mod|member` vocabulary.

## What tightening it would break

**In the product as it stands: nothing.** Every consumer is `service_role`, and
`BYPASSRLS` means the policy is never consulted for any of them. There is no
browser read to lose.

The cost is therefore not breakage but **coupling**: after tightening, any
future feature that serves a channel list straight from the browser must send a
user JWT carrying `app_user_id`, and an anonymous visitor to a `public` Verse
would see no channels at all until a deliberate public-read branch is added for
the 7 channels in the 6 active public Verses. That branch is a product decision
about whether channel *existence* is public information, which is why this is
reported rather than repaired.

## Recommendation

Repair it, in its own artifact, with an explicit decision on two questions:
(1) should `mod` channels be visible to non-moderator members, and (2) should
channels in `public` Verses be listable anonymously. Until then it is a live
read leak of 118 private-Verse channel definitions, and it should not be counted
as gated merely because it has a policy.
