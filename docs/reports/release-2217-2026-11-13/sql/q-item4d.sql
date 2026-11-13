\t on
\pset format unaligned
SELECT profiledata::jsonb->>'pfp' FROM verse_sub_accounts WHERE profiledata::jsonb->>'pfp' LIKE 'https://i.pinimg.com/%' LIMIT 3;
