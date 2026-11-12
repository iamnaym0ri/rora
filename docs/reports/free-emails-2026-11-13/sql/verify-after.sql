-- Free-emails brief, step 4 verification (READ ONLY). Labels only; no address, id (other than 28/30) or username.
BEGIN READ ONLY;
\if :{?verse_ids}
\else
\set verse_ids '{}'
\endif
SELECT now()::timestamptz(0) AS at,
 (SELECT count(*) FROM rora) AS accounts,
 (SELECT count(*) FROM rora WHERE id NOT IN (28, 30)) AS other_accounts,
 (SELECT count(*) FROM oauth_identities) AS provider_links,
 (SELECT count(*) FROM oauth_identities WHERE user_id IN (28, 30)) AS links_28_30,
 (SELECT count(*) FROM verses) AS verses,
 (SELECT count(*) FROM verses WHERE owner_user_id IN (28, 30)) AS verses_owned_28_30,
 (SELECT count(*) FROM verses WHERE verse_id = ANY (:'verse_ids'::bigint[]) AND slug NOT LIKE 'erased-%') AS listed_not_erased,
 (SELECT count(*) FROM verse_memberships WHERE user_id IN (28, 30)) AS memberships_28_30,
 (SELECT count(*) FROM rora_posts) AS posts,
 (SELECT count(*) FROM storage.objects WHERE bucket_id <> 'photodna-runtime') AS storage_objects,
 (SELECT pg_size_pretty(sum((metadata->>'size')::bigint)) FROM storage.objects WHERE bucket_id <> 'photodna-runtime') AS storage_bytes,
 (SELECT count(*) FROM account_deletion_requests WHERE status IN ('pending', 'purging')) AS open_deletions,
 (SELECT count(*) FROM media_object_cleanup WHERE completed_at IS NULL) AS media_cleanup_open,
 (SELECT count(*) FROM session WHERE sess->'user'->>'id' IN ('28', '30') AND expire > now()) AS live_sessions_28_30;
ROLLBACK;
