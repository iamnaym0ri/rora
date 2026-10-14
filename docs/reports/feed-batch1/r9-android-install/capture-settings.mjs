import { writeFileSync } from 'node:fs';
import { settings } from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
writeFileSync(process.argv[2],JSON.stringify({atUtc:new Date().toISOString(),settings:settings()},null,2)+'\n');
