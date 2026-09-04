./aestheticBuilder/node_modules/pg-pool/README.md:324:If you have weekly bursts of traffic which peak at 1,000 requests per second, you might want to grow your replicas to 10 during this period. Without setting `maxUses`, the new replicas will not be adopted by the app servers without an intervention -- namely, restarting each in turn in order to build up new connection pools that are balanced against all the replicas. Adding additional app server instances will help to some extent because they will adopt all the replicas in an even way, but the initial app servers will continue to focus additional load on the original replicas.
./aestheticBuilder/node_modules/pg-pool/README.md:326:This is where the `maxUses` configuration option comes into play. Setting `maxUses` to 7500 will ensure that over a period of 30 minutes or so the new replicas will be adopted as the pre-existing connections are closed and replaced with new ones, thus creating a window for eventual balance.
./docs/runtimeLogs.md:104:1/1 replicas never became healthy!
./docs/runtimeLogs.md:211:1/1 replicas never became healthy!
./docs/parking2.md:96:1/1 replicas never become healthy
./docs/railwayLogs.md:104:1/1 replicas never became healthy!
./docs/railwayLogs.md:211:1/1 replicas never became healthy!
./docs/parking.md:132:The operator scaled current managed-Supabase writers to zero replicas before taking the final snapshot.
./docs/reports/2026-09-02-pipeline-state-and-cutover-readiness.md:288:REPLICAS      realtime_replication_connection · streaming
./docs/reports/infrastructure/private-data-plane-railway-tailnet-integration-report.md:485:legitimate replicas of the same service and both hold exactly the same two
./docs/reports/infrastructure/bridge-repair-and-production-ovh-cutover.md:91:Railway config confirms the deploy was actually gated on health: `healthcheckPath: /health`, `healthcheckTimeout: 30`, status `SUCCESS`, `numReplicas: 1`.
./docs/reports/infrastructure/bridge-repair-and-production-ovh-cutover.md:206:**Not performed** — it must run *after* `rora` reaches 0 replicas, or it will be immediately stale.
./docs/reports/infrastructure/bridge-repair-and-production-ovh-cutover.md:217:`node scripts/syncTelemetryDelta.mjs` is idempotent and takes seconds. It is the first action after replicas reach 0.
./docs/reports/infrastructure/bridge-repair-and-production-ovh-cutover.md:308:> **Scale the `rora` service to 0 replicas** (Railway dashboard, or a token with account-level replica permission).
./docs/reports/infrastructure/bridge-repair-and-production-ovh-cutover.md:310:> **Expected result:** `rora` reaches 0 replicas; `api.rorasocial.com` stops answering; `platform_process_runs` stops growing on managed.
./docs/reports/infrastructure/final-managed-to-ovh-refresh-certification.md:585:configuration — only by scaling the service to zero replicas or by a code change.
./docs/reports/infrastructure/final-managed-to-ovh-refresh-certification.md:630:if `rora` is scaled to zero replicas first — which is what brief §4 assumed had
./docs/reports/infrastructure/cutover-readiness-and-blockers.md:5:**Requested:** scale `rora` to 0 replicas → re-run the telemetry sync → reach byte-for-byte → proceed to cutover if possible, otherwise report and stop.
./docs/reports/infrastructure/cutover-readiness-and-blockers.md:29:Scaling replicas requires an account-scoped token or the dashboard. **Operator action.**
./docs/reports/infrastructure/cutover-readiness-and-blockers.md:166:Variables can be reverted, but replicas cannot be scaled with this token. A
./docs/reports/infrastructure/private-data-plane-final-hardening-report.md:54:answer was **no**: two replicas did not share load, so the second one bought
./docs/reports/infrastructure/private-data-plane-final-hardening-report.md:283:The gateway was scaled to `numReplicas: 2`. Both replicas came up as **distinct
./docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md:129:| `rora-tail-gateway` | readiness endpoint + healthcheck; rebuilt from source | replicas=1 · health=/health (timeout 30s) · public domains=0 · vars=['HEALTH_PORT', 'LISTEN_PORT', 'PORT', 'TARGET_ADDR', 'TS_AUTHKEY', 'TS_HOSTNAME'] |
./docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md:130:| `rora-tail-pg` | readiness endpoint + healthcheck; rebuilt from source | replicas=1 · health=/health (timeout 30s) · public domains=0 · vars=['HEALTH_PORT', 'LISTEN_PORT', 'PORT', 'TARGET_ADDR', 'TS_AUTHKEY', 'TS_HOSTNAME'] |
./docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md:131:| `rora-tail-probe` | decommissioned — every credential removed | replicas=1 · health=none (timeout -s) · public domains=0 · vars=['DECOMMISSIONED'] |
./backend-logic/verseArch/platformHeartbeat/platformHeartbeatContract.js:184: * exists to record; a deployment id alone would make two replicas collide on
./backend-logic/node_modules/pg-pool/README.md:324:If you have weekly bursts of traffic which peak at 1,000 requests per second, you might want to grow your replicas to 10 during this period. Without setting `maxUses`, the new replicas will not be adopted by the app servers without an intervention -- namely, restarting each in turn in order to build up new connection pools that are balanced against all the replicas. Adding additional app server instances will help to some extent because they will adopt all the replicas in an even way, but the initial app servers will continue to focus additional load on the original replicas.
./backend-logic/node_modules/pg-pool/README.md:326:This is where the `maxUses` configuration option comes into play. Setting `maxUses` to 7500 will ensure that over a period of 30 minutes or so the new replicas will be adopted as the pre-existing connections are closed and replaced with new ones, thus creating a window for eventual balance.
./backend-logic/node_modules/@paralleldrive/cuid2/README.md:128:Alternatively, you've played it safe and you only let your database create ids. Writes only happen on a master database, and load is spread out over read replicas. But with this kind of strain, you have to start scaling your database writes horizontally, too, and suddenly your application starts to crawl (if the db is smart enough to guarantee unique ids between write hosts), or you start getting id collisions between different db hosts, so your write hosts don't agree about which ids represent which data.
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:81:    { no: 3, name: "replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:82:    { no: 4, name: "max_replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:125:    { no: 4, name: "replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:126:    { no: 5, name: "min_replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:127:    { no: 6, name: "max_replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:221:    { no: 3, name: "replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:222:    { no: 4, name: "max_replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:270:    { no: 4, name: "replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.js:271:    { no: 5, name: "max_replicas", kind: "scalar", T: 5 /* ScalarType.INT32 */ },
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:162:   * @generated from field: int32 replicas = 3 [deprecated = true];
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:165:  replicas: number;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:168:   * @generated from field: int32 max_replicas = 4 [deprecated = true];
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:171:  maxReplicas: number;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:307:   * @generated from field: int32 replicas = 4;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:309:  replicas: number;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:312:   * @generated from field: int32 min_replicas = 5;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:314:  minReplicas: number;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:317:   * @generated from field: int32 max_replicas = 6;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:319:  maxReplicas: number;
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:606:   * @generated from field: int32 replicas = 3 [deprecated = true];
./backend-logic/node_modules/@livekit/protocol/src/gen/livekit_cloud_agent_pb.d.ts:609:  replicas: number;
