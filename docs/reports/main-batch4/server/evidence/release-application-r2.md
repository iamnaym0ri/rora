# MAIN-B4 R2 release application (`4bc50183`): APPLIED

**Result.** Every step of [`release-proposal-r2.md`](https://github.com/iamnaym0ri/rora/blob/4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35/docs/reports/main-batch4/server/release-proposal-r2.md) (on R2) was applied on 2026-10-17 between 06:31 and 06:54 UTC, in order, each verified before the next. P3 first stopped below the owner's threshold. The owner raised the worker's memory limit and gave written instructions for P3–P5. The steps then completed.

| Step | Outcome |
| --- | --- |
| **P2, provider** | **PASS.** One real Google Video Intelligence request with the worker's service account and the synthetic 50,000,000-byte clip (sha256 `c2c2ddd5…`). The adapter returned `completed`, the result was `pass`, and coverage was complete: 59 frames from 438 to 59,026 ms of 60,000 ms, largest gap 1,197 ms. There was 1 submission and 16 polls, and the in-memory store recorded `completed`. Run 06:35:33–06:37:05Z. |
| **P3, memory** | **2/2 slots.** The worker limit is now 5.0 GB (owner change, about 06:42Z; it was 3.0). With the models counted at the highest observed model-loaded plateau (2.2698 GB), headroom is 2.73 GiB, or 2.54 GiB if Railway's GB are decimal. Both are at least the 2.5 GiB the 2/2 row needs. |
| **P4, storage path** | **Envoy `/storage/v1/` route timeout raised from `30s` to `120s`** (owner instruction, the proposal's alternative), on `rora-data-vps`. Only the `supabase-envoy` container was restarted: 06:48:35Z, healthy at 06:48:46Z. No new throughput measurement was taken, as the owner said. The September certification (40 MiB at 723–792 Mbit/s from Railway through the gateway bridge) is recorded as supporting evidence. |
| **P5, worker variables** | Set on worker `adorable-analysis` only, at 06:49:11Z. Before, all four were unset. After: `RORA_SCAN_MAX_INLINE_BYTES=50000000`, `RORA_VIDEO_INLINE_MAX_BYTES=50000000`, `RORA_MEDIA_VIDEO_CONCURRENCY=2`, `RORA_MEDIA_IMAGE_CONCURRENCY=2`. The worker redeployed as `2cce0a2c` (`SUCCESS` about 06:51:25Z). Its own report shows video `inlineMaxBytes` 50000000 and lanes image 2 and video 2. |
| **R2 API deploy** | **Live.** Deployment **`19ff295a-51cc-42d3-bd3e-dcb0db29c360`** from commit `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35`: triggered 06:52:01Z, `SUCCESS` 06:52:53Z. `/health` shows `deployedSha=4bc50183…` and `status=ok`; at 06:53:56Z all **13/13 workers** were ok. `cf3a490d` is `REMOVED` and can still be rolled back. 0 automatic triggers. API variables unchanged (fingerprint `eba81d06fd01dbcc`, the same as at R's release). Other services unchanged. |

**Not done, as the grant requires:**
- no other environment variable or service changed: the API variables and the worker's other variables are unchanged, and the bridges, dispatcher and other services were not touched;
- no website or Vercel deploy;
- no SQL;
- no deletion;
- no real user content.

## Authority and scope

- **Authority:** owner grant 3 of 2026-10-17, scoped and one-time, given in this interactive operator session on rora-Server (Claude Opus 5.5).
- **Mid-run decision:** after P3 stopped, the owner answered in this session:
  - "Worker memory is now 5 GB. Re-measure P3 headroom against the new limit, with the models counted. If it's ≥ 2.5 GiB, set P5 with 2/2 slots; otherwise set 2/1 (needs 1.6 GiB). Scan cap 50,000,000, video inline 50,000,000 (P2 passed).
  - P4: don't measure. Raise the /storage/v1/ route timeout to 120 s instead (the proposal's alternative); record before/after.
  - Then deploy R2 4bc50183 and write the receipt."

  For P4 the owner also selected "Accept Sept certification". Both were honoured: the timeout was raised as written, and the certification is recorded as supporting evidence.
- **Relay:** no production action ran through the relay. The relay server agent was idle throughout.

## Judgement calls, disclosed

### 1. P3 stopped first, on the models

The memory table measures required headroom "above the worker's normal 24-hour peak, **which includes its models**" (`capacity-memory-bound.md`). At 06:31Z the worker was `SLEEPING`. Its 24-hour and 7-day peak was only 0.090 GB, because it had done no work and loaded no models since 2026-10-07 (`LOAD_MODEL_ON_STARTUP=0`).

The 30-day history read differently:

| When | Memory | CPU | Reading |
| --- | --- | --- | --- |
| 2026-10-04 01:38–01:41Z | **3.0 GB, the old limit** | 1.7–2.3 cores | then fell to 0.06 GB: a restart |
| 2026-10-05 00:42–06:22Z | flat **2.27 GB** for 341 min | 0 after the first minute | models loaded, idle |
| 2026-10-05 17:27–18:47Z | flat **1.27 GB** | 0 after the first minute | models loaded, idle |

Against the 3.0 GB limit, headroom with the models counted was 0.73–1.73 GiB. That is below the grant's 1.3 GiB minimum at the high end, so the session stopped and asked. Nothing had been changed.

The owner then raised the limit to 5 GB. That change redeployed the worker as `4628ee0d` at 06:42:19Z, from `b4642c05` (`main`) instead of `ae721153`. The `embed-worker` tree is identical in `ae721153`, `b4642c05` and R2 (`4c0ffe3e…`). Re-measured against 4.999999488 GB with the 2.2698 GB plateau, headroom is 2.73 or 2.54 GiB, so the row is 2/2.

The Oct 4 limit-hit is consistent with four concurrent image jobs at the default 4/4 slots, which is the load the table bounds. Counting it as a job load rather than a baseline is the reading the table's formula assumes.

### 2. P2 ran in a container, not on the worker

- **Code:** R2's exact `embed-worker` (git archive) and `provider-acceptance-check.py` (sha256 `c17190f6…`).
- **`make`:** run literally on this host. Its `ffmpeg` call went through a shim to the cached `linuxserver/ffmpeg` image (ffmpeg 9.0, `--network none`).
- **`check`:** run in `python:3.11.12-slim` with `requests 2.32.3`, `google-auth 2.40.3` and `pillow 11.2.1`. There is no ffprobe in that image, so the duration came from the worker's own MP4 parser (`mp4_mvhd`). That is the same `container_parser` path the live worker reports.
- **Credential:** the worker's existing service account (`rora-media-screening@…`, the principal the live worker reports). It was read from the worker's Railway variable `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` and passed to the container through the environment only. It was never printed, logged, written to disk or put on a command line, and output was scrubbed.
- **Data:** no database, storage, worker state or user content was involved.

### 3. P4: no throughput measurement

- **No synthetic object of 40 MB or more exists:** the September recon objects `channel-hub-attachments/__recon/ladder-{40,10}MiB.bin` answer `400 not found` to a HEAD request.
- **The worker's own path** (`rora-tail-gateway.railway.internal:8080`, then the bridge, the tailnet, and Envoy `:8000` on the data host) can only be measured from inside Railway.

The owner chose the proposal's alternative instead. The edit kept the bind-mounted file's inode, so the container sees it. The diff is exactly line 296 of `lds.template.yaml` (`timeout: 30s` became `timeout: 120s`), on the only `/storage/v1/` route. The other 19 routes keep 30s.

## Rollback position

| Change | Rollback |
| --- | --- |
| R2 API deploy | Redeploy `cf3a490d` (`2ccb0ec0`, identical runtime), then B `14d2f11b` (`69ff67d5`) per the R proposal. **Never `79b56524`.** |
| P5 | Remove the four variables from the worker in one change; the worker redeploys. Defaults return: 12 MiB caps, 4/4 slots. Files over 12 MiB are then held for review again. |
| P4 | On `rora-data-vps`, `cat /opt/rora-data/supabase/volumes/api/envoy/lds.template.yaml.pre-r2-p4-20261017T064835Z > …/lds.template.yaml`. Use `cat` so the inode is kept. Then `docker restart supabase-envoy`. |
| Worker memory limit | An owner setting (5 GB). Not changed by this session. |

## Timeline (UTC, 2026-10-17)

| Time | Event |
| --- | --- |
| 06:27:44 | Preflight: R2 fetched, proposal read. The relay server agent was idle |
| 06:31:09 | Railway services and worker variables read (names only; values only for the 50 MB settings, all unset) |
| 06:31:26–06:33 | P3 metrics, 24-hour, 7-day and 30-day; episode analysis |
| 06:34:52–06:35:14 | P2 `make`: exactly 50,000,000 bytes, 60 s 1080p30 H.264 |
| 06:35:33–06:37:05 | P2 `check`: **PASS** |
| 06:35:57 | API `/health` ok on `2ccb0ec0`, 14/14 workers |
| 06:36:38 | P4 recon-object HEAD: not found |
| about 06:38 | P3 STOP, owner asked |
| about 06:42 | Owner raised the worker memory limit to 5 GB; worker redeployed `4628ee0d` (06:42:19) |
| 06:46:57 | P3 re-measured: 2/2 |
| 06:48:35–46 | P4: Envoy timeout 120s, proxy restart, healthy |
| 06:48:59–06:49:00 | Storage through the gateway 200; API `/health` ok |
| 06:49:10–11 | P5 variables set |
| 06:51:25 | Worker `2cce0a2c` `SUCCESS`; 06:51:42 health and capabilities verified |
| 06:52:00–01 | R2 deploy guards passed (prior `cf3a490d` active and can be rolled back, `/health` ok on `2ccb0ec0`, 0 triggers); triggered `19ff295a` |
| 06:52:53 | `19ff295a` `SUCCESS`; `/health deployedSha=4bc50183…`, `status=ok` |
| 06:53:45 | 13 workers listed; `essential.moderation_media` `unknown` for one sample |
| 06:53:56 | 13/13 workers ok; `cf3a490d` `REMOVED`; only `19ff295a` active |

## Appendix: verbatim outputs

### Railway services and worker variables, before (06:31Z)

`node rail3.mjs services`, `node rail3.mjs wvars`

```
{"at":"2026-10-17T06:31:09.350Z","services":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:undefined:SUCCESS"],"latest":"2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:undefined:SUCCESS"},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:undefined:SUCCESS"],"latest":"715c064b-f309-49a1-90cc-92c5bf448613:undefined:SUCCESS"},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:undefined:SUCCESS"],"latest":"6cdd774c-4df2-43be-91ad-703aabd7b684:undefined:SUCCESS"},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c05:SUCCESS"],"latest":"4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c05:SUCCESS"},{"id":"6c69ae7e-7a42-40a1-9cf7-45936d7e298c","name":"rora","active":["cf3a490d-cb83-4ae2-95a8-761a803ce75d:2ccb0ec0:SUCCESS"],"latest":"cf3a490d-cb83-4ae2-95a8-761a803ce75d:2ccb0ec0:SUCCESS"},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:undefined:SLEEPING"],"latest":"c15b5dff-c1ee-4448-b52b-9b86fd371e6d:undefined:SLEEPING"},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b30567:SUCCESS"],"latest":"56210975-4eda-4169-b65b-4b17db2e6651:e1b30567:SUCCESS"},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db:SUCCESS"],"latest":"af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db:SUCCESS"},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db:SUCCESS"],"latest":"fdbe9986-60e7-49bd-be91-110df5129f54:256b58db:SUCCESS"},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[],"latest":"ccb26812-e72f-4c45-8269-bfaa411ffb54:4fc7df43:FAILED"},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db:SUCCESS"],"latest":"26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db:SUCCESS"},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["c5a9faa0-9c95-45aa-b745-e8fbeb3be624:ae721153:SLEEPING"],"latest":"c5a9faa0-9c95-45aa-b745-e8fbeb3be624:ae721153:SLEEPING"}]}
{"at":"2026-10-17T06:31:10.199Z","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","variableNames":["AESTHETIC_MATCH_THRESH","AUTH_TOKEN","DATABASE_URL","EMBED_MODEL","EMBED_PRETRAINED","GOOGLE_VISION_API_KEY","LOAD_MODEL_ON_STARTUP","MAX_IMAGES","PIP_EXTRA_INDEX_URL","RAILWAY_ENVIRONMENT","RAILWAY_ENVIRONMENT_ID","RAILWAY_ENVIRONMENT_NAME","RAILWAY_PRIVATE_DOMAIN","RAILWAY_PROJECT_ID","RAILWAY_PROJECT_NAME","RAILWAY_PUBLIC_DOMAIN","RAILWAY_SERVICE_ADORABLE_ANALYSIS_URL","RAILWAY_SERVICE_FUNCTION_BUN_URL","RAILWAY_SERVICE_ID","RAILWAY_SERVICE_NAME","RAILWAY_SERVICE_RORA_URL","RAILWAY_STATIC_URL","RORA_SAFETY_SYSTEM_ACTOR_ID","RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON","RUN_POLLER","SUPABASE_SERVICE_ROLE_KEY","SUPABASE_URL"],"shown":{"RAILWAY_DEPLOYMENT_DRAINING_SECONDS":"(unset)","RORA_MEDIA_IMAGE_CONCURRENCY":"(unset)","RORA_MEDIA_VIDEO_CONCURRENCY":"(unset)","RORA_RENDITION_MAX_PIXELS":"(unset)","RORA_SCAN_MAX_INLINE_BYTES":"(unset)","RORA_VIDEO_FRAME_SAMPLING":"(unset)","RORA_VIDEO_INLINE_MAX_BYTES":"(unset)","RORA_VIDEO_INLINE_POLL_SECONDS":"(unset)","RORA_VIDEO_MAX_SUBMISSIONS":"(unset)","RORA_VIDEO_OPERATION_WINDOW_SECONDS":"(unset)"},"workerVariablesFingerprint":"f4e4d2280ebd97eb","apiVariablesFingerprint":"508b4afb6d1ec292"}
```

### Worker storage host and model settings (non-secret)

`inline/worker-storage-host.mjs`; `inline/worker-model-config.mjs`

```
{"workerSupabaseUrlHost":"rora-tail-gateway.railway.internal:8080","protocol":"http:","path":"/"}
{"EMBED_MODEL":"ViT-B-32","EMBED_PRETRAINED":"laion2b_s34b_b79k","LOAD_MODEL_ON_STARTUP":"0","RUN_POLLER":"0","MAX_IMAGES":"4","AESTHETIC_MATCH_THRESH":"0.20"}
```

### P3 metrics: 24 h, 7 d, 30 d (90 d query failed client-side), worker-instance query (unsupported field)

`node rail3.mjs metrics 24|168|720|2160`

```
{"at":"2026-10-17T06:31:26.893Z","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","hours":24,"start":"2026-10-16T06:31:26.225Z","summary":{"MEMORY_USAGE_GB":{"samples":1441,"first":1792132260,"last":1792218660,"max":0.090226688,"maxAt":"2026-10-17T00:02:00.000Z","latest":0.076120064,"min":0},"MEMORY_LIMIT_GB":{"samples":1441,"first":1792132260,"last":1792218660,"max":2.999996416,"maxAt":"2026-10-17T00:02:00.000Z","latest":2.999996416,"min":0},"CPU_USAGE":{"samples":1441,"first":1792132260,"last":1792218660,"max":0.014297366666666667,"maxAt":"2026-10-17T00:02:00.000Z","latest":0,"min":0},"CPU_LIMIT":{"samples":1441,"first":1792132260,"last":1792218660,"max":2,"maxAt":"2026-10-17T00:02:00.000Z","latest":2,"min":0}}}
{"at":"2026-10-17T06:31:30.020Z","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","hours":168,"start":"2026-10-10T06:31:27.260Z","summary":{"MEMORY_USAGE_GB":{"samples":10081,"first":1791613860,"last":1792218660,"max":0.090226688,"maxAt":"2026-10-17T00:02:00.000Z","latest":0.076120064,"min":0},"MEMORY_LIMIT_GB":{"samples":10081,"first":1791613860,"last":1792218660,"max":2.999996416,"maxAt":"2026-10-11T00:05:00.000Z","latest":2.999996416,"min":0},"CPU_USAGE":{"samples":10081,"first":1791613860,"last":1792218660,"max":0.015750866666666665,"maxAt":"2026-10-13T00:02:00.000Z","latest":0,"min":0},"CPU_LIMIT":{"samples":10081,"first":1791613860,"last":1792218660,"max":2,"maxAt":"2026-10-11T00:05:00.000Z","latest":2,"min":0}}}
{"at":"2026-10-17T06:32:12.354Z","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","hours":720,"start":"2026-09-17T06:32:07.051Z","summary":{"MEMORY_USAGE_GB":{"samples":43201,"first":1789626720,"last":1792218720,"max":2.999996416,"maxAt":"2026-10-04T01:38:00.000Z","latest":0.076120064,"min":0},"MEMORY_LIMIT_GB":{"samples":43201,"first":1789626720,"last":1792218720,"max":2.999996416,"maxAt":"2026-09-18T00:01:00.000Z","latest":2.999996416,"min":0},"CPU_USAGE":{"samples":43201,"first":1789626720,"last":1792218720,"max":2.3035295,"maxAt":"2026-10-04T01:39:00.000Z","latest":0,"min":0},"CPU_LIMIT":{"samples":43201,"first":1789626720,"last":1792218720,"max":2,"maxAt":"2026-09-18T00:01:00.000Z","latest":2,"min":0}}}
{"at":"2026-10-17T06:32:19.558Z","step":"FAIL","error":"Maximum call stack size exceeded"}
{"serviceInstance":{"err":"Railway request failed: Cannot query field \"limitOverride\" on type \"ServiceInstance\"."}}
```

### P3 30-day episodes and Oct 5 profile, worker deployment history

`node memseries.mjs`, `node memdetail.mjs`

```
{"window":["2026-09-17T06:32Z","2026-10-17T06:32Z"],"samples":43201,"minutesAtOrAbove":{"0.5GB":426,"1GB":426,"2GB":345,"2.9GB":4}}
{"dailyPeakGB":{"2026-09-17":0,"2026-09-18":0.052,"2026-09-19":0.054,"2026-09-20":0.052,"2026-09-21":0.052,"2026-09-22":0.063,"2026-09-23":0.063,"2026-09-24":0.063,"2026-09-25":0.052,"2026-09-26":0.057,"2026-09-27":0.112,"2026-09-28":0.15,"2026-09-29":0.098,"2026-09-30":0.118,"2026-10-01":0.117,"2026-10-02":0.117,"2026-10-03":0.123,"2026-10-04":3,"2026-10-05":2.27,"2026-10-06":0.094,"2026-10-07":0.093,"2026-10-08":0.141,"2026-10-09":0.11,"2026-10-10":0.109,"2026-10-11":0.083,"2026-10-12":0.083,"2026-10-13":0.084,"2026-10-14":0.084,"2026-10-15":0.084,"2026-10-16":0.084,"2026-10-17":0.09}}
{"episode":"2026-10-04T01:38Z..2026-10-04T01:41Z","minutes":4,"peakGB":3,"peakAt":"2026-10-04T01:38Z","cpuPeakCores":2.3}
{"episode":"2026-10-05T00:42Z..2026-10-05T06:22Z","minutes":341,"peakGB":2.27,"peakAt":"2026-10-05T00:43Z","cpuPeakCores":2.26}
{"episode":"2026-10-05T17:27Z..2026-10-05T18:47Z","minutes":81,"peakGB":1.891,"peakAt":"2026-10-05T17:27Z","cpuPeakCores":0.19}
{"oct4_0120_0210":"01:20=0.10/0.0 01:21=0.10/0.0 01:22=0.10/0.0 01:23=0.10/0.0 01:24=0.10/0.0 01:25=0.10/0.0 01:26=0.10/0.0 01:27=0.10/0.0 01:28=0.10/0.0 01:29=0.10/0.0 01:30=0.10/0.0 01:31=0.10/0.0 01:32=0.10/0.0 01:33=0.10/0.0 01:34=0.10/0.0 01:35=0.10/0.0 01:36=0.10/0.0 01:37=0.10/0.0 01:38=3.00/1.7 01:39=3.00/2.3 01:40=3.00/1.1 01:41=3.00/2.3 01:42=0.08/0.0 01:43=0.06/0.0 01:44=0.06/0.0 01:45=0.06/0.0 01:46=0.06/0.0 01:47=0.06/0.0 01:48=0.06/0.0 01:49=0.06/0.0 01:50=0.06/0.0 01:51=0.06/0.0 01:52=0.06/0.0 01:53=0.06/0.0 01:54=0.06/0.0 01:55=0.06/0.0 01:56=0.06/0.0 01:57=0.06/0.0 01:58=0.06/0.0 01:59=0.06/0.0 02:00=0.06/0.0 02:01=0.06/0.0 02:02=0.06/0.0 02:03=0.06/0.0 02:04=0.06/0.0 02:05=0.06/0.0 02:06=0.06/0.0 02:07=0.06/0.0 02:08=0.06/0.0 02:09=0.06/0.0 02:10=0.06/0.0"}
{"episode":"05 00:42-06:22","minutes":341,"memGB":{"p10":2.27,"p50":2.27,"p90":2.27,"max":2.27},"cpuCores":{"p50":0,"p90":0,"max":2.26},"every20min":"00:42=2.23/0.91 01:02=2.27/0.00 01:22=2.27/0.00 01:42=2.27/0.00 02:02=2.27/0.00 02:22=2.27/0.00 02:42=2.27/0.00 03:02=2.27/0.00 03:22=2.27/0.00 03:42=2.27/0.00 04:02=2.27/0.00 04:22=2.27/0.00 04:42=2.27/0.00 05:02=2.27/0.00 05:22=2.27/0.00 05:42=2.27/0.00 06:02=2.27/0.00 06:22=2.27/0.00"}
{"episode":"05 17:27-18:47","minutes":81,"memGB":{"p10":1.27,"p50":1.27,"p90":1.57,"max":1.89},"cpuCores":{"p50":0,"p90":0,"max":0.19},"every20min":"17:27=1.89/0.19 17:47=1.27/0.00 18:07=1.27/0.00 18:27=1.27/0.00 18:47=1.27/0.00"}
{"deployment":"c5a9faa0-9c95-45aa-b745-e8fbeb3be624","status":"SLEEPING","createdAt":"2026-10-07T22:25:16.229Z","sha":"ae721153","reason":"deploy"}
{"deployment":"2c526af1-28d1-49dc-b505-54046e94c67a","status":"SKIPPED","createdAt":"2026-10-06T02:56:32.049Z","sha":"256b58db","reason":null}
{"deployment":"99eb5a8d-70b7-4a14-b51d-d3f453f89e4f","status":"SKIPPED","createdAt":"2026-10-05T21:55:29.557Z","sha":"77ffc6d8","reason":null}
{"deployment":"5f8320ba-c4e8-4ca1-9151-8adfcf6c08d5","status":"SKIPPED","createdAt":"2026-10-05T21:45:06.847Z","sha":"4a2f0b54","reason":null}
{"deployment":"70bf2b2e-033a-4545-8efc-a9177c7cf725","status":"SKIPPED","createdAt":"2026-10-05T20:37:31.140Z","sha":"66690b37","reason":null}
{"deployment":"41263d99-2782-4e0b-900d-ce058f9ff3da","status":"SKIPPED","createdAt":"2026-10-05T20:32:58.303Z","sha":"880f9bbf","reason":null}
{"deployment":"72ad2c54-c7af-47ec-8643-fd7556e1a722","status":"SKIPPED","createdAt":"2026-10-05T19:26:47.780Z","sha":"38a910cf","reason":null}
{"deployment":"04fb22c5-e253-4670-bec3-144b2079be57","status":"SKIPPED","createdAt":"2026-10-05T19:15:14.181Z","sha":"6b88d0c3","reason":null}
{"deployment":"0f277aea-4a29-49b7-ad4a-9dd290ae0352","status":"SKIPPED","createdAt":"2026-10-05T06:27:10.780Z","sha":"62adecf9","reason":null}
{"deployment":"874e9ad4-a838-4a4c-897f-893e092eb0ca","status":"REMOVED","createdAt":"2026-10-05T06:21:22.805Z","sha":"1941fe5e","reason":"deploy"}
{"deployment":"aea87637-356a-4262-b068-26c26036a568","status":"SKIPPED","createdAt":"2026-10-04T04:33:28.677Z","sha":"3b28b1c0","reason":null}
{"deployment":"469c101c-e9a9-4623-9aab-7194d0f3ef27","status":"REMOVED","createdAt":"2026-10-04T04:27:42.625Z","sha":"235840be","reason":"deploy"}
```

### P2 make (06:34:52–06:35:14Z)

`PATH=r2/bin:$PATH TMPDIR=r2/tmp python3 provider-acceptance-check.py make r2/clip/b4-50mb.mp4`, then an independent ffprobe of the clip

```
{"made": "/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/r2/clip/b4-50mb.mp4", "bytes": 50000000}
c2c2ddd5eb5dc3eb00d60920ce76783b802c75840071dbabe9a49b136d42ab8d  clip/b4-50mb.mp4
{
    "programs": [

    ],
    "stream_groups": [

    ],
    "streams": [
        {
            "codec_name": "h264",
            "width": 1920,
            "height": 1080,
            "r_frame_rate": "30/1"
        }
    ],
    "format": {
        "format_name": "mov,mp4,m4a,3gp,3g2,mj2",
        "duration": "60.000000"
    }
}
```

### P2 check (06:35:33–06:37:05Z)

`node p2-check.mjs` → `docker run … rora-p2-check:local python provider-acceptance-check.py check /w/embed-worker /clip/b4-50mb.mp4`

```
{"at":"2026-10-17T06:35:33.513Z","step":"credential","source":"Railway worker variable RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON","type":"service_account","projectId":"project-4a46ffd6-fff3-469e-8c0","valuePrinted":false}
{
  "bytes": 50000000,
  "exactN": true,
  "sha256": "c2c2ddd5eb5dc3eb00d60920ce76783b802c75840071dbabe9a49b136d42ab8d",
  "inlineRequestBase64Chars": 66666668,
  "probe": {
    "durationMs": 60000,
    "method": "mp4_mvhd",
    "durationUnknown": false
  },
  "submissions": 1,
  "polls": 16,
  "final": {
    "status": "completed",
    "outcome": "pass",
    "reasonCodes": [],
    "coverage": {
      "kind": "provider_frames",
      "durationMs": 60000,
      "durationUnknown": false,
      "segmentStartMs": 0,
      "segmentEndMs": 59967,
      "firstOffsetMs": 438,
      "lastOffsetMs": 59026,
      "frames": 59,
      "maxGapMs": 1197,
      "complete": true,
      "shortfall": null,
      "durationSource": "mp4_mvhd"
    },
    "error": null,
    "operationRef": "projects/683861559332/locations/us-east1/operations/5277031965842638457"
  },
  "storeStatus": "completed",
  "storeError": {
    "submissions": 1
  },
  "pass": true,
  "finishedAt": 1792219024.594351
}
{"at":"2026-10-17T06:37:05.006Z","step":"check-exit","exit":0,"signal":null}
exit=0
2026-10-17T06:37:05Z
```

### API health before changes (06:35:57Z)

`node rel.mjs health` (summarized)

```
{"at":"2026-10-17T06:35:57.144Z","httpStatus":200,"status":"ok","deployedSha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","workersAllOk":true,"workers":14,"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
```

### P4 recon-object HEAD (06:36:38Z)

`inline/p4-recon-object-head.mjs`. Storage answers 400 with a 69-byte not-found body

```
{"storageHost":"rora-data-vps.tail3e8e6b.ts.net:8000"}
{"at":"2026-10-17T06:36:38.855Z","HEAD":"channel-hub-attachments/__recon/ladder-40MiB.bin","status":400,"contentLength":"69","lastModified":null}
{"at":"2026-10-17T06:36:39.092Z","HEAD":"channel-hub-attachments/__recon/ladder-10MiB.bin","status":400,"contentLength":"69","lastModified":null}
```

### P3 after the owner's 5 GB change (06:46Z)

`node rail3.mjs metrics 1`, `node rail3.mjs wdeploys`, `node p3.mjs`. In p3.mjs the second, lower-plateau window returned an empty reading, so it is not used; the 1.27 GB figure is from memdetail above

```
{"at":"2026-10-17T06:46:18.129Z","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","hours":1,"start":"2026-10-17T05:46:16.295Z","summary":{"MEMORY_USAGE_GB":{"samples":61,"first":1792215960,"last":1792219560,"max":0.044363776,"maxAt":"2026-10-17T06:44:00.000Z","latest":0.044361728,"min":0},"MEMORY_LIMIT_GB":{"samples":61,"first":1792215960,"last":1792219560,"max":4.999999488,"maxAt":"2026-10-17T06:44:00.000Z","latest":4.999999488,"min":0},"CPU_USAGE":{"samples":61,"first":1792215960,"last":1792219560,"max":0.01433255,"maxAt":"2026-10-17T06:44:00.000Z","latest":0,"min":0},"CPU_LIMIT":{"samples":61,"first":1792215960,"last":1792219560,"max":2,"maxAt":"2026-10-17T06:44:00.000Z","latest":2,"min":0}}}
{"at":"2026-10-17T06:46:18.501Z","worker":{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","latest":{"id":"4628ee0d-9571-4e9c-8965-49ed547fdc8f","status":"SUCCESS","sha":"b4642c052118e47f296f9373b494e0deb673d1ae","createdAt":"2026-10-17T06:42:19.769Z"},"active":[{"id":"4628ee0d-9571-4e9c-8965-49ed547fdc8f","status":"SUCCESS","sha":"b4642c052118e47f296f9373b494e0deb673d1ae","createdAt":"2026-10-17T06:42:19.769Z"}]}}
{"at":"2026-10-17T06:46:57.627Z","limitNow":4.999999488,"currentUsage":0.04435968,"conservative_highest_models_loaded_plateau_2026_10_05_0043_0622":{"modelsLoadedBaseline":2.2698,"headroomIfBinary":2.73,"headroomIfDecimal":2.543,"rowWorstCase":"2/2"},"lower_plateau_2026_10_05_1747_1847":{"modelsLoadedBaseline":0,"headroomIfBinary":5,"headroomIfDecimal":4.657,"rowWorstCase":"2/2"}}
```

### P4 Envoy, read-only inspection (06:47Z)

```
## ssh -o BatchMode=yes -o HostName=100.115.119.16 rora-vps (tailnet; the public address 40.160.137.98:22 timed out), read-only
$ hostname; date -u; sudo -n true; docker ps | grep -iE "envoy|kong|gateway|storage"
vps-b16b28cb
2026-10-17T06:47:46Z
sudo-ok
supabase-envoy	envoyproxy/envoy:v1.39.0	Up 2 days (healthy)
supabase-storage	supabase/storage-api:v1.60.4	Up 2 days (healthy)

$ docker inspect supabase-envoy (mounts, command, compose labels)
/opt/rora-data/supabase/volumes/api/envoy/docker-entrypoint.sh -> /docker-entrypoint.sh (ro)
/opt/rora-data/supabase/volumes/api/envoy/cds.yaml -> /etc/envoy/cds.yaml (ro)
/opt/rora-data/supabase/volumes/api/envoy/envoy.yaml -> /etc/envoy/envoy.yaml (ro)
/opt/rora-data/supabase/volumes/api/envoy/lds.template.yaml -> /etc/envoy/lds.template.yaml (ro)
[] /bin/sh [/docker-entrypoint.sh]
/opt/rora-data/supabase /opt/rora-data/supabase/docker-compose.yml,/opt/rora-data/supabase/docker-compose.rora-bindings.yml,/opt/rora-data/supabase/docker-compose.rora-ipv6.yml

$ cd /opt/rora-data/supabase/volumes/api/envoy; ls -la; sha256sum *.yaml docker-entrypoint.sh; grep -nE "timeout|storage" lds.template.yaml
-rw-r--r-- 1 ubuntu ubuntu  5901 Aug 30 05:47 cds.yaml
-rwxr-xr-x 1 ubuntu ubuntu  1304 Aug 30 05:47 docker-entrypoint.sh
-rw-r--r-- 1 ubuntu ubuntu   677 Aug 30 05:47 envoy.yaml
-rw-r--r-- 1 ubuntu ubuntu 49422 Aug 30 05:47 lds.template.yaml
1d7514b891370ed27c25911df008887402e16ab09273e6e433225bb7f09f7905  cds.yaml
3697f23b0be9ec5b829f937c600eb9b878f1f778ab510b42ad5e4f14742447e9  envoy.yaml
55f5b61fff7409a29f7fe2a0d4a35ba77cf83f849eb411ab89602b3f364f81bd  lds.template.yaml
7ae0abaa8d76332d001e60dc29d4f29985890f89e04ee78489abbf680495631d  docker-entrypoint.sh
lds.template.yaml: 20 routes with "timeout: 30s" and one with "timeout: 150s" (line 267); the only storage route is lines 291-296:
                      - match:
                          prefix: /storage/v1/
                        route:
                          cluster: storage
                          prefix_rewrite: /
                          timeout: 30s
docker-entrypoint.sh: substitutes the keys into lds.template.yaml -> /etc/envoy/lds.yaml at container start, then `exec envoy -c /etc/envoy/envoy.yaml`.

$ stat lds.template.yaml; live generated config in the container; container state
inode=505053 size=49422 mtime=2026-08-30 05:47:34.185412974 +0000
/etc/envoy/lds.yaml: 20 x "timeout: 30s"; storage route: prefix /storage/v1/, cluster storage, prefix_rewrite /, timeout: 30s
2026-10-14T17:01:57.867284566Z healthy restarts=0
```

### P4 Envoy change (06:48:35–46Z)

`inline/p4-envoy.sh` over ssh

```
start 2026-10-17T06:48:35Z
55f5b61fff7409a29f7fe2a0d4a35ba77cf83f849eb411ab89602b3f364f81bd  lds.template.yaml
55f5b61fff7409a29f7fe2a0d4a35ba77cf83f849eb411ab89602b3f364f81bd  lds.template.yaml.pre-r2-p4-20261017T064835Z
--- diff backup -> new:
296c296
<                           timeout: 30s
---
>                           timeout: 120s
inode before=505053 after=505053
d3db97086e4e3f0353c7037397593c12a4a6a0c5314074e9a3b26179c0f52e7f  lds.template.yaml
                          timeout: 120s
restart 2026-10-17T06:48:35Z
health=healthy at 2026-10-17T06:48:46Z started=2026-10-17T06:48:35.72766661Z
3:                          prefix: /storage/v1/
5:                          cluster: storage
6:                          prefix_rewrite: /
7:                          timeout: 120s
routes_30s=19 routes_120s=1
100.89.55.69 - - [17/Oct/2026:06:48:45 +0000] "POST /rest/v1/rpc/push_find_recoverable_events_v1 HTTP/1.1" 200 2 "-" "node"
100.89.55.69 - - [17/Oct/2026:06:48:45 +0000] "POST /rest/v1/rpc/push_settle_unconfirmed_bindings_v1 HTTP/1.1" 200 31 "-" "node"
100.89.55.69 - - [17/Oct/2026:06:48:45 +0000] "POST /rest/v1/rpc/push_reclaim_expired_leases_v1 HTTP/1.1" 200 1 "-" "node"
100.89.55.69 - - [17/Oct/2026:06:48:45 +0000] "POST /rest/v1/rpc/push_expire_deliveries_v1 HTTP/1.1" 200 1 "-" "node"
100.89.55.69 - - [17/Oct/2026:06:48:45 +0000] "POST /rest/v1/rpc/push_claim_deliveries_v1 HTTP/1.1" 200 2 "-" "node"
```

### P4 verification (06:48:59Z)

`inline/p4-verify.mjs`; `node rel.mjs health` (summarized)

```
{"at":"2026-10-17T06:48:59.280Z","GET":"/storage/v1/version","via":"rora-data-vps.tail3e8e6b.ts.net:8000","status":200,"ms":334,"body":"1.60.4"}
{"at":"2026-10-17T06:48:59.514Z","GET":"/storage/v1/bucket","via":"rora-data-vps.tail3e8e6b.ts.net:8000","status":200,"ms":233,"body":"3 buckets"}
{"at":"2026-10-17T06:49:00.158Z","httpStatus":200,"status":"ok","deployedSha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","workersAllOk":true,"workers":14,"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
```

### P5 variables (06:49:10–11Z)

`node rail3.mjs setwvars RORA_SCAN_MAX_INLINE_BYTES=50000000 RORA_VIDEO_INLINE_MAX_BYTES=50000000 RORA_MEDIA_VIDEO_CONCURRENCY=2 RORA_MEDIA_IMAGE_CONCURRENCY=2`

```
{"at":"2026-10-17T06:49:10.400Z","step":"before","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","shown":{"RAILWAY_DEPLOYMENT_DRAINING_SECONDS":"(unset)","RORA_MEDIA_IMAGE_CONCURRENCY":"(unset)","RORA_MEDIA_VIDEO_CONCURRENCY":"(unset)","RORA_RENDITION_MAX_PIXELS":"(unset)","RORA_SCAN_MAX_INLINE_BYTES":"(unset)","RORA_VIDEO_FRAME_SAMPLING":"(unset)","RORA_VIDEO_INLINE_MAX_BYTES":"(unset)","RORA_VIDEO_INLINE_POLL_SECONDS":"(unset)","RORA_VIDEO_MAX_SUBMISSIONS":"(unset)","RORA_VIDEO_OPERATION_WINDOW_SECONDS":"(unset)"},"workerVariablesFingerprint":"f4e4d2280ebd97eb","apiVariablesFingerprint":"508b4afb6d1ec292"}
{"at":"2026-10-17T06:49:11.777Z","step":"after","worker":"93baea88-56c5-4451-b0dd-e87c3256c05a","set":{"RORA_SCAN_MAX_INLINE_BYTES":"50000000","RORA_VIDEO_INLINE_MAX_BYTES":"50000000","RORA_MEDIA_VIDEO_CONCURRENCY":"2","RORA_MEDIA_IMAGE_CONCURRENCY":"2"},"shown":{"RAILWAY_DEPLOYMENT_DRAINING_SECONDS":"(unset)","RORA_MEDIA_IMAGE_CONCURRENCY":"2","RORA_MEDIA_VIDEO_CONCURRENCY":"2","RORA_RENDITION_MAX_PIXELS":"(unset)","RORA_SCAN_MAX_INLINE_BYTES":"50000000","RORA_VIDEO_FRAME_SAMPLING":"(unset)","RORA_VIDEO_INLINE_MAX_BYTES":"50000000","RORA_VIDEO_INLINE_POLL_SECONDS":"(unset)","RORA_VIDEO_MAX_SUBMISSIONS":"(unset)","RORA_VIDEO_OPERATION_WINDOW_SECONDS":"(unset)"},"workerVariablesFingerprint":"98571655098707d7","otherWorkerVariablesUnchanged":true,"apiVariablesUnchanged":true}
```

### P5 worker redeploy

`node rail3.mjs wdeploys` every 15 s

```
2026-10-17T06:49:21.243Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:49:36.754Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:49:52.219Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:50:07.705Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:50:23.191Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:50:38.726Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:50:54.209Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df BUILDING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:BUILDING,4628ee0d:SUCCESS
2026-10-17T06:51:09.843Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df DEPLOYING b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:DEPLOYING,4628ee0d:SUCCESS
2026-10-17T06:51:25.317Z latest 2cce0a2c-e0b0-4ec5-a375-6d6aebf101df SUCCESS b4642c05 2026-10-17T06:49:11.711Z active 2cce0a2c:SUCCESS
```

### P5 worker health and capabilities (06:51:42Z)

`inline/p5-worker-health.mjs`

```
{"at":"2026-10-17T06:51:42.858Z","GET":"/health","status":200,"ms":437,"body":{"ok":true,"worker_id":"rora-embed-64f2de68","device":"unknown","has_db":true,"model_loaded":false,"aesthetic_match_thresh":0.2,"aesthetic_topk":3,"emb_version":1,"label_version":1}}
{"at":"2026-10-17T06:51:43.567Z","GET":"/moderation/capabilities","status":200,"ms":704}
{
 "ok": true,
 "worker_id": "rora-embed-64f2de68",
 "workerBootAt": "2026-10-17T06:51:06.986303Z",
 "policy": {
  "active": true,
  "versionId": "99af5178-4da2-4f09-aeab-fcb7d8028a05",
  "version": "1.1.0",
  "mappingVersion": "sfw-2026-10-06.1",
  "required": [
   "suitability.image",
   "suitability.video"
  ],
  "unknownRequired": []
 },
 "mappingVersion": "sfw-2026-10-06.1",
 "ignoredEnv": [],
 "capabilities": {
  "suitability.image": {
   "provider": "google.vision",
   "model": "builtin/stable",
   "auth": "api_key_header",
   "status": "configured",
   "credentialEnv": [
    "GOOGLE_VISION_API_KEY"
   ],
   "requestBudgetBytes": 8388608,
   "maxBatchImages": 16,
   "animatedFrameLimit": 64,
   "renditionVersion": "r1-jpeg-2048-anim1024-q85"
  },
  "suitability.video": {
   "provider": "google.videointelligence",
   "model": "builtin/stable",
   "auth": "service_account_oauth",
   "status": "configured",
   "source": "env_json",
   "reason": null,
   "credentialType": "service_account",
   "projectId": "project-4a46ffd6-fff3-469e-8c0",
   "principal": "rora-media-screening@project-4a46ffd6-fff3-469e-8c0.iam.gserviceaccount.com",
   "ignoredEnv": [],
   "credentialEnv": [
    "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON",
    "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE",
    "GOOGLE_APPLICATION_CREDENTIALS"
   ],
   "inlineMaxBytes": 50000000,
   "operationWindowSeconds": 600,
   "maxSubmissions": 2,
   "inlinePollSeconds": 30,
   "durationProbe": "container_parser"
  },
  "suitability.video_frames_supplementary": {
   "enabled": false,
   "extractor": "unavailable",
   "maxSamples": 32,
   "minIntervalMs": 1000,
   "neverComplete": true
  },
  "child_safety.known_image": {
   "vendor": "microsoft.photodna",
   "credentialEnv": [
    "RORA_PHOTODNA_SUBSCRIPTION_KEY",
    "RORA_PHOTODNA_ENDPOINT"
   ],
   "credentialsPresent": false,
   "protocol": "pending_vendor_access",
   "status": "unavailable_not_required",
   "reason": "not_activated_by_policy"
  },
  "child_safety.known_video": {
   "vendor": "google.csai_match",
   "credentialEnv": [
    "RORA_CSAI_MATCH_CREDENTIALS_FILE"
   ],
   "credentialsPresent": false,
   "protocol": "pending_vendor_access",
   "status": "unavailable_not_required",
   "reason": "not_activated_by_policy"
  },
  "child_safety.priority": {
   "vendor": "google.content_safety_api",
   "credentialEnv": [
    "RORA_CONTENT_SAFETY_API_KEY"
   ],
   "credentialsPresent": false,
   "protocol": "pending_vendor_access",
   "status": "unavailable_not_required",
   "reason": "not_activated_by_policy"
  }
 },
 "unsupportedClasses": [
  "audio",
  "pdf",
  "text"
 ],
 "note": "No general classifier produces a child-safety finding. Specialist capabilities are interfaces awaiting vendor access and are not active.",
 "dispatch": {
  "image": {
   "concurrency": 2,
   "inflight": 0,
   "claimed": 0,
   "finished": 0,
   "errors": 0,
   "maxInflight": 0,
   "nextDueIn": null
  },
  "video": {
   "concurrency": 2,
   "inflight": 0,
   "claimed": 0,
   "finished": 0,
   "errors": 0,
   "maxInflight": 0,
   "nextDueIn": null
  }
 },
 "admissionLedger": true,
 "screeningResults": true
}
```

### R2 API deploy (06:52:00–54Z)

`node rel.mjs deploy 4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35 cf3a490d-cb83-4ae2-95a8-761a803ce75d 2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49`

```
{"at":"2026-10-17T06:52:00.698Z","step":"preconditions","source":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","prior":{"id":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","status":"SUCCESS","sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:17:22.769Z","canRollback":true},"varsBefore":"eba81d06fd01dbcc","health":{"status":"ok","deployedSha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49"}}
{"at":"2026-10-17T06:52:01.947Z","step":"triggered","deploymentId":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","source":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35"}
{"at":"2026-10-17T06:52:02.085Z","step":"status","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"INITIALIZING","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":false}}
{"at":"2026-10-17T06:52:12.311Z","step":"status","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"BUILDING","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":false}}
{"at":"2026-10-17T06:52:43.037Z","step":"status","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"DEPLOYING","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":false}}
{"at":"2026-10-17T06:52:53.255Z","step":"status","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"SUCCESS","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":true}}
{"at":"2026-10-17T06:52:54.155Z","step":"PASS","deploymentId":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"SUCCESS","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","version":"4bc50183b7cd","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
```

### R2 health with workers, old deployment, Railway state (06:53–54Z)

`node rel.mjs health` every 10 s until 13 workers are ok (summarized); `node rel.mjs dep cf3a490d…`; `node rel.mjs rail` (summarized)

```
{"at":"2026-10-17T06:53:14.062Z","httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","workerCount":0,"workersAllOk":true,"notOk":[],"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
{"at":"2026-10-17T06:53:24.716Z","httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","workerCount":1,"workersAllOk":true,"notOk":[],"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
{"at":"2026-10-17T06:53:35.296Z","httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","workerCount":1,"workersAllOk":true,"notOk":[],"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
{"at":"2026-10-17T06:53:45.812Z","httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","workerCount":13,"workersAllOk":false,"notOk":[["essential.moderation_media","unknown"]],"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
{"at":"2026-10-17T06:53:56.442Z","httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","workerCount":13,"workersAllOk":true,"notOk":[],"checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}}
{"at":"2026-10-17T06:53:56.856Z","deployment":{"id":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","status":"REMOVED","sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:17:22.769Z","canRollback":true}}
{"at":"2026-10-17T06:53:57.613Z","automaticApiTriggers":0,"apiActive":["19ff295a-51cc-42d3-bd3e-dcb0db29c360:4bc50183:SUCCESS"],"apiVariablesFingerprint":"eba81d06fd01dbcc","otherServices":["rora-tail-gateway=2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null","rora-tail-pg=715c064b-f309-49a1-90cc-92c5bf448613:null","Redis=6cdd774c-4df2-43be-91ad-703aabd7b684:null","push dispatcher=4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae","function-bun=c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null","builder=56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371","verse rec worker=af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1","growth daily=fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1","audience daily=","scrapper=26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1","adorable-analysis=2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}
```

## Appendix: scripts

sha256 of each script, plus the clip and the checked-out check script:

```
58995ce3ded68c2d0115ced8be08efda9834883d355b7916784b0aa988b83625  rail3.mjs
8d2f88978b1b9433f5ed1c9ecc95a0c8cdc91950758617d30e881fecae0a36d2  p2-check.mjs
7d48ad013e188a427a205a06089727d6bedf54930b380ea96a0c3e18acc89e2e  p3.mjs
7f294808af45996362acd2666e7b266198239a3fdfc2a4ed72bcdb0c61d85437  memseries.mjs
e3cd51df6816b4ec47a78ac0da5458b3961f099ea45086c9e23e3cf2b58afb51  memdetail.mjs
d213eb0ca46a5e153ab36df0322e5293bb75227561c74b1ae4d3665d36cc071c  bin/ffmpeg
8dec306ea433f8b9ce66fb2aef79932f3dbafb49dd2f7c98b88d451d4333effa  p2img/Dockerfile
56ce732c4471e71b5c3098a01c31610e7338e38927d8b78fd3b0bc40be5fdd2c  rel.mjs
2790dae803225ea78e4ccd50fc7e180e540a347743d1fb2da2d65c099b31c42f  inline/p4-envoy.sh
b81cfaef0b5dd0c543a3f59c8515d0f4c7feaa20e4b09ed3cf045a76c38de241  inline/p4-recon-object-head.mjs
3cecb366ce538f5e106430aa160dfbf5b2456ec322967476e500962fea4d60e6  inline/p4-verify.mjs
7615b7b3f7eaea2f9ddd3da474c59c675f363bca372313e445e6c57b2675f36e  inline/p5-worker-health.mjs
81c6739572bb3cbac1c02a4c604a7080d29bc3ed20404a95e11b8b9ee2969519  inline/worker-model-config.mjs
f5be0a5b9cc317d1725efc00a88c923597a2779925fdb06d810463d577e51faf  inline/worker-storage-host.mjs
c17190f6787199e868cdf46b4c506c13ac7f8623970ec142cbc5e77b61d12964  provider-acceptance-check.py
c2c2ddd5eb5dc3eb00d60920ce76783b802c75840071dbabe9a49b136d42ab8d  clip/b4-50mb.mp4
```

### rail3.mjs

```js
// MAIN-B4 R2 operator helper (owner grant 3, 2026-10-17). Railway GraphQL with BUILD_RAILWAY_TOKEN
// from the backend .env. Never prints tokens or secret variable values: only the names of the
// worker's variables, and values for the non-secret 50 MB settings listed in SHOWN.
//   node rail3.mjs services                 -> every service: id, name, active deployments (id:sha:status)
//   node rail3.mjs wvars                    -> worker variable names, SHOWN values, worker+API fingerprints
//   node rail3.mjs metrics [hours]          -> worker memory limit, peak and latest (GB), CPU
//   node rail3.mjs wdeploys                 -> worker latest/active deployments
//   node rail3.mjs setwvars NAME=VALUE ...  -> upsert ONLY the allowed P5 names on the worker service
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const WORKER_NAME = 'adorable-analysis';
const ALLOWED = ['RORA_SCAN_MAX_INLINE_BYTES', 'RORA_VIDEO_INLINE_MAX_BYTES', 'RORA_MEDIA_VIDEO_CONCURRENCY', 'RORA_MEDIA_IMAGE_CONCURRENCY'];
const SHOWN = new Set([...ALLOWED, 'RORA_RENDITION_MAX_PIXELS', 'RORA_VIDEO_MAX_SUBMISSIONS', 'RORA_VIDEO_OPERATION_WINDOW_SECONDS',
  'RORA_VIDEO_INLINE_POLL_SECONDS', 'RORA_VIDEO_FRAME_SAMPLING', 'RAILWAY_DEPLOYMENT_DRAINING_SECONDS']);
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));

export async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { authorization: `Bearer ${local.BUILD_RAILWAY_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'Rora-MainB4-owner-granted-r2/1' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  must(r.ok && !b.errors, 'Railway request failed: ' + (b.errors?.[0]?.message || r.status));
  return b.data;
}
export function fingerprint(v) {
  if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, crypto.randomBytes(32), { mode: 0o600 });
  const sorted = JSON.stringify(v, (k, val) => val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val);
  return crypto.createHmac('sha256', fs.readFileSync(KEY)).update(sorted).digest('hex').slice(0, 16);
}
const safe = (d) => d && ({ id: d.id, status: d.status, sha: d.meta?.commitHash ?? null, createdAt: d.createdAt });
export async function services() {
  const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt meta} activeDeployments{id status createdAt meta}}}}}}}}}', { p: P });
  return d.project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.map((x) => ({
    id: x.node.serviceId, name: x.node.serviceName, latest: safe(x.node.latestDeployment), active: (x.node.activeDeployments || []).map(safe) }));
}
export async function workerId() {
  const w = (await services()).filter((s) => s.name === WORKER_NAME);
  must(w.length === 1, 'worker service not found exactly once');
  return w[0].id;
}
export const variables = async (serviceId) => (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', { p: P, e: E, s: serviceId })).variables;
export const shown = (v) => Object.fromEntries([...SHOWN].sort().map((n) => [n, n in v ? v[n] : '(unset)']));

const [cmd, ...a] = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) try {
  if (cmd === 'services') out({ services: (await services()).map((s) => ({ id: s.id, name: s.name, active: s.active.map((d) => `${d.id}:${d.sha?.slice(0, 8)}:${d.status}`), latest: s.latest && `${s.latest.id}:${s.latest.sha?.slice(0, 8)}:${s.latest.status}` })) });
  else if (cmd === 'wvars') {
    const id = await workerId(); const v = await variables(id);
    out({ worker: id, variableNames: Object.keys(v).sort(), shown: shown(v), workerVariablesFingerprint: fingerprint(v), apiVariablesFingerprint: fingerprint(await variables(API)) });
  } else if (cmd === 'metrics') {
    const id = await workerId(); const hours = Number(a[0] || 24);
    const start = new Date(Date.now() - hours * 3600e3).toISOString();
    const d = await gql('query($p:String!,$e:String!,$s:String!,$start:DateTime!){metrics(projectId:$p,environmentId:$e,serviceId:$s,startDate:$start,sampleRateSeconds:60,measurements:[MEMORY_USAGE_GB,MEMORY_LIMIT_GB,CPU_USAGE,CPU_LIMIT]){measurement values{ts value}}}', { p: P, e: E, s: id, start });
    const summary = Object.fromEntries(d.metrics.map((m) => {
      const vals = m.values.map((x) => x.value); const max = Math.max(...vals); const at = m.values.find((x) => x.value === max)?.ts;
      return [m.measurement, { samples: vals.length, first: m.values[0]?.ts, last: m.values.at(-1)?.ts, max, maxAt: at && new Date(at * 1000).toISOString(), latest: vals.at(-1), min: Math.min(...vals) }];
    }));
    out({ worker: id, hours, start, summary });
  } else if (cmd === 'wdeploys') {
    const w = (await services()).find((s) => s.name === WORKER_NAME); out({ worker: w });
  } else if (cmd === 'setwvars') {
    const pairs = Object.fromEntries(a.map((s) => s.split('=')));
    must(Object.keys(pairs).length && Object.keys(pairs).every((n) => ALLOWED.includes(n)), 'only ' + ALLOWED.join(', ') + ' may be set');
    must(Object.values(pairs).every((v) => /^[0-9]+$/.test(v)), 'values must be integers');
    const id = await workerId();
    const before = await variables(id); const apiBefore = fingerprint(await variables(API));
    out({ step: 'before', worker: id, shown: shown(before), workerVariablesFingerprint: fingerprint(before), apiVariablesFingerprint: apiBefore });
    await gql('mutation($i:VariableCollectionUpsertInput!){variableCollectionUpsert(input:$i)}', { i: { projectId: P, environmentId: E, serviceId: id, variables: pairs, replace: false } });
    const after = await variables(id);
    const others = (v) => Object.fromEntries(Object.entries(v).filter(([n]) => !ALLOWED.includes(n)));
    must(fingerprint(others(after)) === fingerprint(others(before)), 'a non-P5 worker variable changed');
    must(Object.entries(pairs).every(([n, val]) => after[n] === val), 'upsert did not take');
    const apiAfter = fingerprint(await variables(API)); must(apiAfter === apiBefore, 'API variables changed');
    out({ step: 'after', worker: id, set: pairs, shown: shown(after), workerVariablesFingerprint: fingerprint(after), otherWorkerVariablesUnchanged: true, apiVariablesUnchanged: true });
  } else { console.error('usage: services | wvars | metrics [hours] | wdeploys | setwvars NAME=VALUE ...'); process.exitCode = 2; }
} catch (e) { out({ step: 'FAIL', error: e.message }); process.exitCode = 1; }
```

### p2-check.mjs

```js
// P2 launcher (owner grant 3): run provider-acceptance-check.py `check` once, in the rora-p2-check:local
// container (python 3.11, requests, google-auth, pillow; no ffprobe, so the worker's own MP4 parser
// probes the duration, as on the nixpacks worker). The worker's existing service account is read from
// the Railway worker service's RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON and handed to the container
// through the environment only: never printed, logged, written to disk or put on a command line.
import { spawnSync } from 'node:child_process';
const m = await import('./rail3.mjs');
const R = new URL('.', import.meta.url).pathname;
const v = await m.variables('93baea88-56c5-4451-b0dd-e87c3256c05a');
const sa = v.RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON;
if (!sa) { console.log(JSON.stringify({ step: 'STOP', reason: 'worker has no RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON' })); process.exit(1); }
let parsed; try { parsed = JSON.parse(sa); } catch { parsed = null; }
console.log(JSON.stringify({ at: new Date().toISOString(), step: 'credential', source: 'Railway worker variable RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON',
  type: parsed?.type ?? null, projectId: parsed?.project_id ?? null, valuePrinted: false }));
const r = spawnSync('docker', ['run', '--rm', '-e', 'RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON',
  '-v', `${R}src:/w:ro`, '-v', `${R}clip:/clip:ro`, '-w', '/w/embed-worker', 'rora-p2-check:local',
  'python', '/w/docs/reports/main-batch4/server/fix-round/provider-acceptance-check.py', 'check', '/w/embed-worker', '/clip/b4-50mb.mp4'],
  { env: { ...process.env, RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON: sa }, encoding: 'utf8', timeout: 20 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 });
const scrub = (s) => (s || '').split(sa).join('[redacted]');
process.stdout.write(scrub(r.stdout));
process.stderr.write(scrub(r.stderr));
console.log(JSON.stringify({ at: new Date().toISOString(), step: 'check-exit', exit: r.status, signal: r.signal ?? null }));
process.exit(r.status ?? 1);
```

### p3.mjs

```js
// READ ONLY: P3 headroom against the current limit, with the models counted (owner grant 3 follow-up).
const m = await import('./rail3.mjs');
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', S = '93baea88-56c5-4451-b0dd-e87c3256c05a';
const q = (start, end) => m.gql('query($p:String!,$e:String!,$s:String!,$start:DateTime!,$end:DateTime){metrics(projectId:$p,environmentId:$e,serviceId:$s,startDate:$start,endDate:$end,sampleRateSeconds:60,measurements:[MEMORY_USAGE_GB,MEMORY_LIMIT_GB]){measurement values{ts value}}}', { p: P, e: E, s: S, start, end });
const pick = (d, k) => d.metrics.find((x) => x.measurement === k).values;
const now = await q(new Date(Date.now() - 15 * 60e3).toISOString(), null);
const limit = pick(now, 'MEMORY_LIMIT_GB').at(-1).value;
const plateauA = Math.max(...pick(await q('2026-10-05T00:43:00Z', '2026-10-05T06:22:00Z'), 'MEMORY_USAGE_GB').map((x) => x.value));
const plateauB = Math.max(...pick(await q('2026-10-05T17:47:00Z', '2026-10-05T18:47:00Z'), 'MEMORY_USAGE_GB').map((x) => x.value));
const GiB = 2 ** 30;
const row = (h) => (h >= 5.0 ? '4/4' : h >= 2.5 ? '2/2' : h >= 1.6 ? '2/1' : h >= 1.3 ? '1/1' : 'none (stop)');
const calc = (base) => {
  const binary = limit - base;                    // metric "GB" read as GiB
  const decimal = (limit - base) * 1e9 / GiB;     // metric "GB" read as 10^9 bytes
  return { modelsLoadedBaseline: +base.toFixed(4), headroomIfBinary: +binary.toFixed(3), headroomIfDecimal: +decimal.toFixed(3), rowWorstCase: row(Math.min(binary, decimal)) };
};
console.log(JSON.stringify({ at: new Date().toISOString(), limitNow: limit, currentUsage: pick(now, 'MEMORY_USAGE_GB').at(-1).value,
  conservative_highest_models_loaded_plateau_2026_10_05_0043_0622: calc(plateauA), lower_plateau_2026_10_05_1747_1847: calc(plateauB) }));
```

### memseries.mjs

```js
// READ ONLY: worker memory/CPU series summary over 30 days (Railway metrics), no secrets.
const m = await import('./rail3.mjs');
const id = '93baea88-56c5-4451-b0dd-e87c3256c05a';
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8';
const start = new Date(Date.now() - 720 * 3600e3).toISOString();
const d = await m.gql('query($p:String!,$e:String!,$s:String!,$start:DateTime!){metrics(projectId:$p,environmentId:$e,serviceId:$s,startDate:$start,sampleRateSeconds:60,measurements:[MEMORY_USAGE_GB,CPU_USAGE]){measurement values{ts value}}}', { p: P, e: E, s: id, start });
const mem = d.metrics.find((x) => x.measurement === 'MEMORY_USAGE_GB').values;
const cpu = new Map(d.metrics.find((x) => x.measurement === 'CPU_USAGE').values.map((x) => [x.ts, x.value]));
const iso = (ts) => new Date(ts * 1000).toISOString().slice(0, 16) + 'Z';
// Episodes: contiguous minutes with memory >= 0.5 GB.
const eps = []; let cur = null;
for (const x of mem) {
  if (x.value >= 0.5) { if (!cur) cur = { from: x.ts, to: x.ts, peak: 0, peakAt: 0, minutes: 0, cpuPeak: 0 }; cur.to = x.ts; cur.minutes++; if (x.value > cur.peak) { cur.peak = x.value; cur.peakAt = x.ts; } cur.cpuPeak = Math.max(cur.cpuPeak, cpu.get(x.ts) || 0); }
  else if (cur) { eps.push(cur); cur = null; }
}
if (cur) eps.push(cur);
const days = {};
for (const x of mem) { const day = iso(x.ts).slice(0, 10); days[day] = Math.max(days[day] || 0, x.value); }
console.log(JSON.stringify({ window: [iso(mem[0].ts), iso(mem.at(-1).ts)], samples: mem.length,
  minutesAtOrAbove: { '0.5GB': mem.filter((x) => x.value >= 0.5).length, '1GB': mem.filter((x) => x.value >= 1).length, '2GB': mem.filter((x) => x.value >= 2).length, '2.9GB': mem.filter((x) => x.value >= 2.9).length } }));
console.log(JSON.stringify({ dailyPeakGB: Object.fromEntries(Object.entries(days).map(([k, v]) => [k, +v.toFixed(3)])) }));
for (const e of eps) console.log(JSON.stringify({ episode: `${iso(e.from)}..${iso(e.to)}`, minutes: e.minutes, peakGB: +e.peak.toFixed(3), peakAt: iso(e.peakAt), cpuPeakCores: +e.cpuPeak.toFixed(2) }));
const around = mem.filter((x) => x.ts >= Date.parse('2026-10-04T01:20:00Z') / 1000 && x.ts <= Date.parse('2026-10-04T02:10:00Z') / 1000);
console.log(JSON.stringify({ oct4_0120_0210: around.map((x) => `${iso(x.ts).slice(11, 16)}=${x.value.toFixed(2)}/${(cpu.get(x.ts) || 0).toFixed(1)}`).join(' ') }));
```

### memdetail.mjs

```js
// READ ONLY: worker memory profile inside the Oct 5 episodes + worker deployment history. No secrets.
const m = await import('./rail3.mjs');
const id = '93baea88-56c5-4451-b0dd-e87c3256c05a';
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8';
const d = await m.gql('query($p:String!,$e:String!,$s:String!,$start:DateTime!,$end:DateTime!){metrics(projectId:$p,environmentId:$e,serviceId:$s,startDate:$start,endDate:$end,sampleRateSeconds:60,measurements:[MEMORY_USAGE_GB,CPU_USAGE]){measurement values{ts value}}}',
  { p: P, e: E, s: id, start: '2026-10-05T00:30:00Z', end: '2026-10-05T19:00:00Z' });
const mem = d.metrics.find((x) => x.measurement === 'MEMORY_USAGE_GB').values;
const cpu = new Map(d.metrics.find((x) => x.measurement === 'CPU_USAGE').values.map((x) => [x.ts, x.value]));
const iso = (ts) => new Date(ts * 1000).toISOString().slice(11, 16);
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
for (const [label, a, b] of [['05 00:42-06:22', '2026-10-05T00:42:00Z', '2026-10-05T06:23:00Z'], ['05 17:27-18:47', '2026-10-05T17:27:00Z', '2026-10-05T18:48:00Z']]) {
  const xs = mem.filter((x) => x.ts >= Date.parse(a) / 1000 && x.ts < Date.parse(b) / 1000);
  const v = xs.map((x) => x.value); const c = xs.map((x) => cpu.get(x.ts) || 0);
  console.log(JSON.stringify({ episode: label, minutes: xs.length, memGB: { p10: +pct(v, .1).toFixed(2), p50: +pct(v, .5).toFixed(2), p90: +pct(v, .9).toFixed(2), max: +Math.max(...v).toFixed(2) },
    cpuCores: { p50: +pct(c, .5).toFixed(2), p90: +pct(c, .9).toFixed(2), max: +Math.max(...c).toFixed(2) },
    every20min: xs.filter((_, i) => i % 20 === 0).map((x) => `${iso(x.ts)}=${x.value.toFixed(2)}/${(cpu.get(x.ts) || 0).toFixed(2)}`).join(' ') }));
}
const dep = await m.gql('query($p:String!,$e:String!,$s:String!){deployments(first:12,input:{projectId:$p,environmentId:$e,serviceId:$s}){edges{node{id status createdAt meta}}}}', { p: P, e: E, s: id });
for (const { node } of dep.deployments.edges) console.log(JSON.stringify({ deployment: node.id, status: node.status, createdAt: node.createdAt, sha: node.meta?.commitHash?.slice(0, 8) ?? null, reason: node.meta?.reason ?? null }));
```

### ffmpeg

```bash
#!/bin/sh
# Shim: run ffmpeg from the cached linuxserver/ffmpeg image, with the temp dir mounted at the same path.
exec docker run --rm -i --network none --user $(id -u):$(id -g) -v "/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/r2/tmp":"/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/r2/tmp" --entrypoint ffmpeg linuxserver/ffmpeg:latest "$@"
```

### Dockerfile

```dockerfile
FROM python:3.11.12-slim
RUN pip install --no-cache-dir "requests==2.32.3" "google-auth==2.40.3" "pillow==11.2.1"
```

### rel.mjs

```js
// MAIN-B4 release helper (operator session, owner grant 2026-10-17). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs deploy <sha> <priorDeploymentId> <priorSha>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { authorization: `Bearer ${local.BUILD_RAILWAY_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'Rora-MainB4-owner-granted-release/1' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  must(r.ok && !b.errors, 'Railway request failed: ' + (b.errors?.[0]?.message || r.status));
  return b.data;
}
function fingerprint(v) {
  if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, crypto.randomBytes(32), { mode: 0o600 });
  const sorted = JSON.stringify(v, (k, val) => val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val);
  return crypto.createHmac('sha256', fs.readFileSync(KEY)).update(sorted).digest('hex').slice(0, 16);
}
const variables = async () => (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', { p: P, e: E, s: API })).variables;
const deployment = async (id) => (await gql('query($id:String!){deployment(id:$id){id status canRollback canRedeploy createdAt meta}}', { id })).deployment;
const safe = (d) => d && ({ id: d.id, status: d.status, sha: d.meta?.commitHash ?? null, repo: d.meta?.repo ?? null, branch: d.meta?.branch ?? null, createdAt: d.createdAt, canRollback: d.canRollback });
async function services() {
  const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt meta} activeDeployments{id status createdAt meta}}}}}}}}}', { p: P });
  return d.project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.map((x) => ({
    id: x.node.serviceId, name: x.node.serviceName, latest: safe(x.node.latestDeployment), active: (x.node.activeDeployments || []).map(safe) }));
}
async function triggers() {
  const d = await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}', { p: P, e: E, s: API });
  return d.deploymentTriggers.edges.length;
}
async function health() {
  const r = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  const workers = Object.fromEntries(Object.entries(b.workers || {}).map(([k, w]) => [k, w.status]));
  return { httpStatus: r.status, status: b.status, deployedSha: b.deployedSha, version: b.version, checks: b.checks, workersAllOk: Object.values(workers).every((s) => s === 'ok'),
    workers, action_receipts: b.workers?.['essential.action_receipts'] };
}
const unrelated = (sv) => sv.filter((s) => s.id !== API).map((s) => ({ id: s.id, name: s.name, active: s.active.map((a) => a.id + ':' + a.sha) }));

const [cmd, ...a] = process.argv.slice(2);
try {
  if (cmd === 'health') out({ health: await health() });
  else if (cmd === 'rail') {
    const sv = await services(); const api = sv.find((s) => s.id === API);
    out({ automaticApiTriggers: await triggers(), api: { latest: api.latest, active: api.active }, otherServices: unrelated(sv), apiVariablesFingerprint: fingerprint(await variables()) });
  } else if (cmd === 'dep') out({ deployment: safe(await deployment(a[0])) });
  else if (cmd === 'deploy') {
    const [S, PRIOR, OLD] = a; must(/^[0-9a-f]{40}$/.test(S) && PRIOR && /^[0-9a-f]{40}$/.test(OLD), 'usage: deploy <sha40> <priorDeploymentId> <priorSha40>');
    must(await triggers() === 0, 'Automatic API deployment trigger present');
    const varsBefore = fingerprint(await variables());
    const before = await services(); const api = before.find((s) => s.id === API);
    must(api.active.some((d) => d.id === PRIOR && d.sha === OLD), 'Prior deployment is not the active one');
    const p = await deployment(PRIOR); must(p.canRollback, 'Prior deployment rollback no longer available');
    const h0 = await health(); must(h0.status === 'ok' && h0.deployedSha === OLD, 'Health is not ok on the prior sha before deploy');
    out({ step: 'preconditions', source: S, prior: safe(p), varsBefore, health: { status: h0.status, deployedSha: h0.deployedSha } });
    const res = await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}', { s: API, e: E, c: S });
    const id = res.serviceInstanceDeployV2; must(typeof id === 'string', 'Deployment response missing ID');
    out({ step: 'triggered', deploymentId: id, source: S });
    const deadline = Date.now() + 25 * 60 * 1000; let last, done;
    while (Date.now() < deadline) {
      const d = await deployment(id);
      if (d.status !== last) { last = d.status; out({ step: 'status', deployment: safe(d) }); }
      if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'].includes(d.status)) throw Error('Deployment ended ' + d.status);
      if (d.status === 'SUCCESS') { must(d.meta?.commitHash === S, 'Deployment source mismatch: ' + d.meta?.commitHash); done = safe(d); break; }
      await new Promise((r) => setTimeout(r, 10000));
    }
    must(done, 'Deployment completion timeout');
    let h;
    for (let i = 0; i < 36; i++) { h = await health(); if (h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S) break; await new Promise((r) => setTimeout(r, 5000)); }
    must(h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S, 'Health/source verification failed: ' + JSON.stringify({ s: h.status, sha: h.deployedSha }));
    const varsAfter = fingerprint(await variables()); must(varsAfter === varsBefore, 'API variables changed during deploy');
    const after = await services(); must(JSON.stringify(unrelated(after)) === JSON.stringify(unrelated(before)), 'Unrelated service deployments changed');
    out({ step: 'PASS', deploymentId: id, deployment: done, health: h, varsUnchanged: true, unrelatedUnchanged: true, automaticApiTriggers: await triggers() });
  } else { console.error('usage: health | rail | dep <id> | deploy <sha> <prior> <priorSha>'); process.exitCode = 2; }
} catch (e) { out({ step: 'FAIL', error: e.message }); process.exitCode = 1; }
```

### worker-storage-host.mjs

```js
// node --input-type=module (run from r2/): the worker's SUPABASE_URL host only (not a secret).
const m = await import("./rail3.mjs"); const v = await m.variables("93baea88-56c5-4451-b0dd-e87c3256c05a");
const u = new URL(v.SUPABASE_URL); console.log(JSON.stringify({ workerSupabaseUrlHost: u.host, protocol: u.protocol, path: u.pathname }));
```

### worker-model-config.mjs

```js
// node --input-type=module (run from r2/): the worker's non-secret model settings.
const m = await import("./rail3.mjs"); const v = await m.variables("93baea88-56c5-4451-b0dd-e87c3256c05a");
const show = ["EMBED_MODEL","EMBED_PRETRAINED","LOAD_MODEL_ON_STARTUP","RUN_POLLER","MAX_IMAGES","AESTHETIC_MATCH_THRESH"];
console.log(JSON.stringify(Object.fromEntries(show.map(n=>[n, v[n] ?? "(unset)"]))));
```

### p4-recon-object-head.mjs

```js
// node --input-type=module: HEAD only (no bytes) for the September synthetic recon objects, over the tailnet gateway.
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const env = require("dotenv").parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const base = env.SUPABASE_URL.replace(/\/$/, ""); const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY };
console.log(JSON.stringify({ storageHost: new URL(base).host }));
for (const label of ["40MiB", "10MiB"]) {
  const r = await fetch(`${base}/storage/v1/object/authenticated/channel-hub-attachments/__recon/ladder-${label}.bin`, { method: "HEAD", headers: H, signal: AbortSignal.timeout(15000) });
  console.log(JSON.stringify({ at: new Date().toISOString(), HEAD: `channel-hub-attachments/__recon/ladder-${label}.bin`, status: r.status, contentLength: r.headers.get("content-length"), lastModified: r.headers.get("last-modified") }));
}
```

### p4-envoy.sh

```bash
# Run on rora-data-vps over the tailnet: ssh -o BatchMode=yes -o HostName=100.115.119.16 rora-vps '<this script>'
set -e; cd /opt/rora-data/supabase/volumes/api/envoy
TS=$(date -u +%Y%m%dT%H%M%SZ); F=lds.template.yaml; B=$F.pre-r2-p4-$TS
echo "start $(date -u +%FT%TZ)"
test "$(sed -n 292p $F | tr -d " ")" = "prefix:/storage/v1/" && test "$(sed -n 294p $F | tr -d " ")" = "cluster:storage" && test "$(sed -n 296p $F | tr -d " ")" = "timeout:30s" || { echo "REFUSED: line 292/294/296 not the storage route"; exit 3; }
INODE0=$(stat -c %i $F); cp -p $F $B; sha256sum $F $B
awk "NR==296{sub(/timeout: 30s/, \"timeout: 120s\")} {print}" $F > /tmp/lds.new.$TS
echo "--- diff backup -> new:"; diff $B /tmp/lds.new.$TS || true
test "$(diff $B /tmp/lds.new.$TS | grep -c "^[<>]")" = 2 || { echo "REFUSED: diff is not exactly one line"; rm -f /tmp/lds.new.$TS; exit 4; }
cat /tmp/lds.new.$TS > $F; rm -f /tmp/lds.new.$TS
INODE1=$(stat -c %i $F); echo "inode before=$INODE0 after=$INODE1"; test "$INODE0" = "$INODE1"
sha256sum $F; docker exec supabase-envoy sed -n 296p /etc/envoy/lds.template.yaml
echo "restart $(date -u +%FT%TZ)"; docker restart supabase-envoy >/dev/null
for i in $(seq 1 60); do s=$(docker inspect supabase-envoy --format "{{.State.Health.Status}}"); [ "$s" = healthy ] && break; sleep 2; done
echo "health=$s at $(date -u +%FT%TZ) started=$(docker inspect supabase-envoy --format "{{.State.StartedAt}}")"
docker exec supabase-envoy sh -c "sed -n 290,300p /etc/envoy/lds.yaml | grep -nE \"prefix|cluster|timeout\"; echo routes_30s=\$(grep -c \"timeout: 30s\" /etc/envoy/lds.yaml) routes_120s=\$(grep -c \"timeout: 120s\" /etc/envoy/lds.yaml)"
docker logs --since 2m supabase-envoy 2>&1 | grep -viE "key|secret|password|token" | tail -5
```

### p4-verify.mjs

```js
// node --input-type=module: Storage through the gateway after the Envoy restart (version + bucket count only).
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const env = require("dotenv").parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const base = env.SUPABASE_URL.replace(/\/$/, ""); const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY };
for (const p of ["/storage/v1/version", "/storage/v1/bucket"]) { const t0 = Date.now(); const r = await fetch(base + p, { headers: H, signal: AbortSignal.timeout(15000) }); const b = await r.text();
  console.log(JSON.stringify({ at: new Date().toISOString(), GET: p, via: new URL(base).host, status: r.status, ms: Date.now() - t0, body: p.endsWith("version") ? b.slice(0, 40) : `${JSON.parse(b).length} buckets` })); }
```

### p5-worker-health.mjs

```js
// node --input-type=module (run from r2/): the worker's own /health and /moderation/capabilities over its public domain.
// The worker's AUTH_TOKEN is read from its Railway variables, sent only to the worker itself, and scrubbed from output.
const m = await import("./rail3.mjs"); const v = await m.variables("93baea88-56c5-4451-b0dd-e87c3256c05a");
const base = "https://" + v.RAILWAY_PUBLIC_DOMAIN; const tok = v.AUTH_TOKEN || v.EMBED_WORKER_TOKEN;
const scrub = (s) => tok ? s.split(tok).join("[redacted]") : s;
const get = async (p, auth) => { const t0 = Date.now(); const r = await fetch(base + p, { headers: auth ? { authorization: "Bearer " + tok } : {}, signal: AbortSignal.timeout(90000) }); return { status: r.status, ms: Date.now() - t0, body: scrub(await r.text()) }; };
const h = await get("/health", false);
console.log(JSON.stringify({ at: new Date().toISOString(), GET: "/health", status: h.status, ms: h.ms, body: JSON.parse(h.body) }));
const c = await get("/moderation/capabilities", true); let body; try { body = JSON.parse(c.body); } catch { body = c.body.slice(0, 300); }
console.log(JSON.stringify({ at: new Date().toISOString(), GET: "/moderation/capabilities", status: c.status, ms: c.ms }));
console.log(JSON.stringify(body, null, 1));
```
