import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
const file = 'rora-frontend/src/main/messages/MessagesSection.jsx';
const current = readFileSync(file);
const accepted = execFileSync('git', ['show', '15059d79291afc6a5e003e063382d9356162c30a:' + file]);
try {
  writeFileSync(file, accepted);
  const run = spawnSync('powershell.exe', ['-NoProfile', '-Command', 'npx --yes --package @playwright/cli playwright-cli -s=c7return run-code --filename docs/reports/codex-c7-android-return-review-2026-10-12-evidence/refresh-403.cli.js'], { encoding: 'utf8', timeout: 55000, maxBuffer: 3000000 });
  writeFileSync('C:/rw/c7-artifacts/return-review-403-negative.txt', (run.stdout || '') + (run.stderr || ''));
  if(run.status !== 0)throw Error('Negative browser probe setup failed; see retained output');
  const result = JSON.parse(run.stdout.split('### Result\n')[1].split('\n')[0]);
  writeFileSync(new URL('browser-negative.json', import.meta.url), JSON.stringify({source:'15059d79291afc6a5e003e063382d9356162c30a',...result},null,2)+'\n');
  if(result.pass || result.after?.canReply !== true)throw Error('Expected stale-success gate failure not reproduced');
  process.stdout.write('Expected accepted-source stale-success failure reproduced in actual Chromium app\n');
} finally { writeFileSync(file, current); }
