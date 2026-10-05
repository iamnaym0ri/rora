import { describe, test, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { serializeUtcPostTimestamp } from '../shared/postTimestamp.js';
import { toMainContentRow, mainContentRowToPacket } from '../roraArch/contracts/mainContentContract.js';

describe('UTC rora_posts projections', () => {
  test('preserves six-digit storage precision, existing offsets and opaque cursors', () => {
    const raw = '2026-10-05T17:27:21.134227';
    const row = toMainContentRow({ id: 41, created_at: raw });
    expect(row.createdAt).toBe(`${raw}Z`);
    expect(row.cursor).toBe(`${raw}|41`);
    expect(mainContentRowToPacket(row).meta.createdAt).toBe(`${raw}Z`);
    for (const offset of ['Z', '+00:00', '-05:00', '+0530']) {
      expect(serializeUtcPostTimestamp(`${raw}${offset}`)).toBe(`${raw}${offset}`);
    }
    expect(serializeUtcPostTimestamp('2026-10-05 17:27:21')).toBe('2026-10-05T17:27:21Z');
    for (const invalid of [null, '', 'yesterday', '2026-10-05', '2026-99-05T17:27:21', 17]) expect(serializeUtcPostTimestamp(invalid)).toBeNull();
  });

  test.each(['UTC', 'America/Chicago'])('same instant and DST transitions under process timezone %s', (tz) => {
    const script = `import {serializeUtcPostTimestamp as fmt} from './shared/postTimestamp.js';
      const stamps=['2026-10-05T17:27:21.134227','2026-03-08T07:59:59','2026-03-08T08:00:00','2026-11-01T06:59:59','2026-11-01T07:00:00'];
      const chicago=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
      process.stdout.write(JSON.stringify(stamps.map(s=>({iso:fmt(s),epoch:Date.parse(fmt(s)),local:chicago.format(new Date(fmt(s)))}))));`;
    const rows = JSON.parse(execFileSync(process.execPath, ['--input-type=module','-e',script], { cwd: new URL('../',import.meta.url), env:{...process.env,TZ:tz},encoding:'utf8' }));
    expect(rows.map(r=>r.local)).toEqual(['12:27:21','01:59:59','03:00:00','01:59:59','01:00:00']);
    expect(rows[0].epoch).toBe(Date.parse('2026-10-05T17:27:21.134Z'));
    expect(rows[2].epoch-rows[1].epoch).toBe(1000);
    expect(rows[4].epoch-rows[3].epoch).toBe(1000);
  });
});
