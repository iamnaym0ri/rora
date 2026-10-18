# MAIN-B5 server baseline confirmation (read-only)

Checked 2026-10-17 by the server agent at the start of MAIN-B5 (`server-start`). Nothing was written to production.

| Check | Result |
|---|---|
| Base commit | `ce477fc694f2805db541b2a8eec67dae869cd584` = R3 `410590b8` plus `docs/reports/main-batch4/final-report.md` only |
| Trees: R3 `410590b8`, R2 `4bc50183` and the base | `backend-logic` `d28820a94d26da2c774176abaa2bc17b1bc75070`, `shared` `28b6c4c2a573c45a0faa762b4b9faa49319f3cda`, `infra` `05c948f48cb9ef0021620d19a472168e042663d6` and `embed-worker` `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770`, identical in all three |
| `GET https://api.rorasocial.com/health` | `status: ok`, `deployedSha: 4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35` |
| `railway deployment list` (project `694d97d3`, service `6c69ae7e`, environment `85b92c97`) | Newest is **`19ff295a-51cc-42d3-bd3e-dcb0db29c360` SUCCESS** at 2026-10-17T06:52:01Z, commit `4bc50183…`. Then `cf3a490d` (REMOVED, `2ccb0ec0`) and `14d2f11b` (REMOVED, `69ff67d5`) |
| Catalog (READ ONLY transaction, rolled back) | `content_reports`: the 13-code reason CHECK, RLS on, unique `content_reports_reporter_subject_uidx`, 1 open report. `bug_reports`: no category CHECK. Verses 1–4 (aesthetics, tech, anime, car): predefined, `invite_only`, active |
| Verse lane | No `verse/*` branch on origin. No sign of a Verse-lane change on the tables B5 touched so far (`content_reports`) |

**Rollback target for B5:** Railway `19ff295a`.
