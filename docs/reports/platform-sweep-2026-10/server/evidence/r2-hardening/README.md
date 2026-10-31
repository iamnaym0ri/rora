# Round 2 small hardening (015, 022, 023, 032, 045, 054): receipts

Base `d9032bc2`. Source + fixture; one passive CORS check on production (a normal GET with an Origin header).

## Passive CORS check (30 Oct)

`GET https://api.rorasocial.com/rora/main/auth/providers` with an Origin header; only `access-control-allow-origin` recorded:

| Origin | ACAO |
|---|---|
| https://app.rorasocial.com | echoed |
| capacitor://localhost | echoed |
| https://localhost | echoed |
| http://localhost | none |
| http://localhost:5173 | echoed (the hardcoded dev origin this fix removes from production) |

The app origins (web, iOS and Android shells) come from the environment list, not from the hardcoded pair, so removing the dev origins in production leaves them untouched.

## Embed worker auth contract (fastapi is not installed here)

`python3 -I embed_worker_auth_contract.py embed-worker/rora_embed_worker.py` extracts `_check_auth` by AST and runs it with a stub `HTTPException`. Result: 8/8 cases (no token configured: 503 with or without a header; missing header 401; wrong 403; right with or without `Bearer`, trimmed: ok). Every route except `/health` calls `_check_auth`: `/debug/imports`, `/debug/sys`, `/embed/image`, `/embed/text`, `/moderation/capabilities`, `/moderation/dispatch`, `/moderation/scan-media` and `/process`.

**Negative control on `d9032bc2`:** the same check fails at the first case (`('', None, 503, 'ok')`). The old check let everything through when no token was set.
