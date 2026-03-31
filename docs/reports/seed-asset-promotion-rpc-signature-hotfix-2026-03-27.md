# Seed Asset Promotion RPC Signature Hotfix

## Summary
- Fixed the seed-asset promotion SQL wrapper so it calls `public.create_verse_post` using named arguments instead of the brittle positional call that failed during backfill.
- After checking the live database catalog, fixed the remaining type mismatch: the live `create_verse_post` function expects `integer` for `p_user_id` and `p_verse_subaccount_id`, not `bigint`.
- This addresses the `42883` error:
  `function public.create_verse_post(bigint, bigint, text, text, text, jsonb, text[], unknown, jsonb) does not exist`
- The hotfix must be applied to the live database function before the backfill script will succeed.

## Fixed
- Updated [backend-logic/migrations/045_seed_asset_post_promotion.sql](c:\Users\Joshua\projects\rora\backend-logic\migrations\045_seed_asset_post_promotion.sql) so fresh environments get the corrected function definition.
- Added [backend-logic/migrations/046_seed_asset_post_promotion_rpc_hotfix.sql](c:\Users\Joshua\projects\rora\backend-logic\migrations\046_seed_asset_post_promotion_rpc_hotfix.sql) so environments that already applied `045` also receive the live function replacement.
- Added [backend-logic/migrations/047_seed_asset_post_promotion_int_arg_hotfix.sql](c:\Users\Joshua\projects\rora\backend-logic\migrations\047_seed_asset_post_promotion_int_arg_hotfix.sql) because the previous hotfix migration may already have been applied before the live type mismatch was confirmed.
- The function now invokes `create_verse_post(...)` with named parameters:
  - `p_user_id`
  - `p_verse_subaccount_id`
  - `p_verse_type`
  - `p_verse_id`
  - `p_caption`
  - `p_media`
  - `p_hashtags`
  - `p_visibility`
  - `p_metadata`
- Explicitly cast the visibility literal to `text` to avoid leaving it as an `unknown` literal inside SQL function resolution.
- Explicitly cast `p_user_id` and `p_verse_subaccount_id` to `integer` to match the live function signature.

## Root Cause
- The existing backend already creates verse posts through the Supabase RPC contract in [backend-logic/shared/sharedModels.js](c:\Users\Joshua\projects\rora\backend-logic\shared\sharedModels.js).
- The new SQL wrapper in `045_seed_asset_post_promotion.sql` called `public.create_verse_post(...)` positionally.
- That positional SQL call did not match the live database function signature, so PostgreSQL failed function resolution before any post could be created.
- After the named-argument fix, the live database still rejected the call because the underlying function is defined as:
  - `public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb)`
- The promotion wrapper still passed `bigint` for the first two arguments, so PostgreSQL again rejected the call.
- The backfill errors were therefore caused by the wrapper implementation, not by missing seed assets or a missing backfill script.

## Partially Fixed
- The repository code is now correct.
- The already-deployed database function will still be broken until the updated SQL is applied in Supabase.

## Deferred
- No automatic self-healing fallback was added in application code for a stale live DB function.
- The chosen fix keeps the durable SQL-side promotion path intact rather than adding a less-atomic JS-side bypass.

## Audit Mismatch
- I did not re-run the live migration or the live backfill against Supabase in this session after preparing the integer-cast hotfix.

## Verification
- Ran:
  - `npm --prefix backend-logic run check:syntax`
- Queried the live database catalog and confirmed:
  - `public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb) -> rora_posts`
- Confirmed the hotfix aligns the promotion wrapper with the existing working call pattern in [backend-logic/shared/sharedModels.js](c:\Users\Joshua\projects\rora\backend-logic\shared\sharedModels.js).

## Operational Note
- To make the fix effective in an environment that already ran the previous hotfix, apply migration `047_seed_asset_post_promotion_int_arg_hotfix.sql`, then rerun:
  - `npm --prefix backend-logic run backfill:seedAssetPromotions`
