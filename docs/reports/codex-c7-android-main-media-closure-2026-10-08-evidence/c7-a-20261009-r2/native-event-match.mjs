// Extract only whether this controlled notification carries the known inbox
// event. Unredacted private notification strings stay in memory, never output.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const raw = execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', 'shell', "dumpsys notification --noredact | grep -E -A 65 'NotificationRecord\\(.*pkg=com.rorasocial.app' || true"], { encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const records = raw.split(/\n(?=\s*NotificationRecord\()/).filter((block) => /NotificationRecord\(.*pkg=com\.rorasocial\.app/.test(block));
const out = { atUtc: new Date().toISOString(), messageId: 312, expectedInboxEventId: 1917, records: records.map((block) => ({ key: /key=([^\s:]+)/.exec(block.split('\n')[0])?.[1] || null, expectedInboxEventMatches: /(?:^|\D)1917(?:\D|$)/.test(/rora\.e=([^\n]*)/.exec(block)?.[1] || ''), eventFieldPresent: /rora\.e=/.test(block) })), notificationActionPerformed: false };
writeFileSync(new URL('./photo-native-event-match.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify(out) + '\n');
