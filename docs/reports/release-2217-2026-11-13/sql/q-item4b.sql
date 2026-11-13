\t on
\pset format unaligned
SELECT profiledata::jsonb->>'pfp' FROM verse_sub_accounts WHERE profiledata::jsonb->>'pfp' LIKE 'https://tsghhaohnxlbdsrawsbc.supabase.co/%' LIMIT 3;
