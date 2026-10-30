// PS-SAFE-API-014 follow-up (coordinator, from #1340): how many accounts have NO known age (no birthday in either
// representation) and no store age signal, so minor mode applies to them at release 2. Read-only; counts only, never
// a row value. "Known" follows readAgeStatus(): birth_date, or birth_date_enc with an age_band.
import { withReadOnly } from "./ro-client.mjs";
const KNOWN = "(r.birth_date IS NOT NULL OR (r.birth_date_enc IS NOT NULL AND r.age_band IS NOT NULL))";
const out = await withReadOnly(async (q) => [
  await q("signals_table", "SELECT to_regclass('public.account_age_signals') IS NOT NULL AS present"),
  await q("columns", `SELECT a.attname FROM pg_attribute a WHERE a.attrelid = 'public.rora'::regclass AND a.attname IN ('birth_date','birth_date_enc','age_band','is_minor','eligibility_review_required') AND NOT a.attisdropped ORDER BY 1`),
  await q("accounts", `SELECT count(*) AS total,
      count(*) FILTER (WHERE ${KNOWN}) AS age_known,
      count(*) FILTER (WHERE NOT ${KNOWN}) AS age_unknown,
      count(*) FILTER (WHERE r.birth_date IS NOT NULL AND r.birth_date > (current_date - interval '18 years') AND r.birth_date <= (current_date - interval '16 years')) AS sixteen_seventeen_by_plain_birthday,
      count(*) FILTER (WHERE r.birth_date_enc IS NOT NULL AND r.is_minor IS TRUE) AS minor_by_sealed_flag
    FROM public.rora r`),
  await q("unknown_with_signal", `SELECT count(*) AS n FROM public.rora r WHERE NOT ${KNOWN}
      AND EXISTS (SELECT 1 FROM public.account_age_signals s WHERE s.user_id = r.id)`),
  await q("unknown_pending_deletion", `SELECT count(*) AS n FROM public.rora r WHERE NOT ${KNOWN}
      AND EXISTS (SELECT 1 FROM public.account_deletion_requests d WHERE d.user_id = r.id)`),
  await q("unknown_by_role", `SELECT r.role, count(*) AS n FROM public.rora r WHERE NOT ${KNOWN} GROUP BY 1 ORDER BY 1`),
  await q("unknown_by_created_via", `SELECT coalesce(r.created_via, '(none)') AS created_via, count(*) AS n FROM public.rora r WHERE NOT ${KNOWN} GROUP BY 1 ORDER BY 1`),
  await q("unknown_last_login", `SELECT count(*) FILTER (WHERE r.last_login_at IS NULL) AS never, count(*) FILTER (WHERE r.last_login_at >= now() - interval '30 days') AS last_30d,
      count(*) FILTER (WHERE r.last_login_at >= now() - interval '90 days') AS last_90d, count(*) FILTER (WHERE r.created_at >= now() - interval '60 days') AS created_last_60d
    FROM public.rora r WHERE NOT ${KNOWN}`),
  await q("unknown_owning_verses", `SELECT count(DISTINCT v.owner_user_id) AS owners, count(*) AS verses FROM public.verses v JOIN public.rora r ON r.id = v.owner_user_id WHERE NOT ${KNOWN}`),
  await q("all_verses", "SELECT count(*) AS verses, count(DISTINCT owner_user_id) AS owners FROM public.verses"),
  await q("unknown_with_posts", `SELECT count(DISTINCT p.user_id) AS authors, count(*) AS posts FROM public.rora_posts p JOIN public.rora r ON r.id = p.user_id WHERE NOT ${KNOWN}`),
  await q("unknown_memberships", `SELECT count(DISTINCT m.user_id) AS members FROM public.verse_memberships m JOIN public.rora r ON r.id = m.user_id WHERE NOT ${KNOWN}`),
  await q("review_column", `SELECT a.attnotnull, pg_get_expr(d.adbin, d.adrelid) AS default_expr FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum WHERE a.attrelid = 'public.rora'::regclass AND a.attname = 'eligibility_review_required'`),
  await q("unknown_review_state", `SELECT count(*) FILTER (WHERE r.eligibility_review_required IS TRUE) AS held, count(*) FILTER (WHERE r.eligibility_review_required IS FALSE) AS not_held, count(*) FILTER (WHERE r.eligibility_review_required IS NULL) AS null_flag FROM public.rora r WHERE NOT ${KNOWN}`),
  await q("owner_controlled_unknown", `SELECT count(*) FILTER (WHERE NOT ${KNOWN}) AS unknown_of_28_30, count(*) AS present_of_28_30 FROM public.rora r WHERE r.id IN (28, 30)`),
]);
console.log(JSON.stringify(out, null, 1));
