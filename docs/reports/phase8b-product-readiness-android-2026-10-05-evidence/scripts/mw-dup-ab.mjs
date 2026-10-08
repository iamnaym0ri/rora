// Phase 8B media window follow-up (F-MW1): does one text send show two pending rows ("tmp_…" and the journal's
// "tmp_saved_…") for a moment? A/B in the open conversation: the same kind of text cue sent once by a script click
// on Send (how the C6 send cases pressed it) and once by a real tap (adb input tap, as a person does). Samples the
// cue's rows every ~40 ms from the tap until one sent row remains. Usage: node mw-dup-ab.mjs <out.json> --thread=<id>
import { writeFileSync } from 'node:fs';
import { Device, hhmmss, logger, sleep } from './mw-common.mjs';
const OUT = process.argv[2];
const THREAD = (process.argv.find((a) => a.startsWith('--thread=')) || '').slice(9);
const out = { case: 'dup-ab', started: new Date().toISOString(), runs: [], steps: [] };
const log = logger(out);
const dev = new Device(out);
try {
  await dev.connect();
  log('conversation', { open: await dev.openThread(THREAD) });
  for (const mode of ['script click', 'real tap']) {
    const cue = `[8B test] MW dup ${mode === 'real tap' ? 'tap' : 'click'} ${hhmmss()}`;
    dev.track.cues.push(cue);
    const t0 = await dev.typeAndSend(cue, { realTap: mode === 'real tap' });
    const timeline = await dev.watch(cue, t0, { done: (rows) => rows.length === 1 && rows[0].state === 'sent', timeoutMs: 15000, every: 40 });
    const most = Math.max(...timeline.map((e) => e.rows.length));
    const run = { mode, cue, mostRowsAtOnce: most, ids: [...new Set(timeline.flatMap((e) => e.rows.map((r) => r.id.replace(/_[0-9a-f-]{20,}$/, '_<op>').replace(/^tmp_\d+_\w+$/, 'tmp_<local>'))))], timeline };
    out.runs.push(run);
    log(mode, { mostRowsAtOnce: most, ids: run.ids, settledAtMs: timeline.at(-1)?.atMs });
    await sleep(2500);
  }
  log('server copies (expected one each)', { copies: await Promise.all(out.runs.map((r) => dev.serverCopies(THREAD, r.cue).then((c) => ({ cue: r.cue, ids: c.map((x) => x.id) })))) });
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally { out.network = dev.net.map(({ t, ...e }) => e); out.ended = new Date().toISOString(); dev.close(); writeFileSync(OUT, JSON.stringify(out, null, 1)); }
