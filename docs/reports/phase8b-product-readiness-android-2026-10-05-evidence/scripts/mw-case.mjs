// Phase 8B live media window, Android side: the A16 (mr.jj, 30) sends to @rora (54), whose side is the website
// (keep the conversation closed there while notifications are measured). One case per run, through Rora's own UI:
//   start-dm  --with=rora                        create/open the DM by contact search; send the window's opening cue
//   photo     --thread=<id> --tile=<regex>       A2: a benign photo chosen in the photo picker, with a caption cue
//   video     --thread=<id> --tile=<regex> [--text-during=<ms>] [--restart=after-confirm]
//                                                A3: a video from the picker; A6: a text sent while it is checked, or
//                                                Rora restarted once the server has confirmed the send
//   remove    --thread=<id> --tile=<regex>       A6: a media send held on the phone before it left (CDP pauses the
//                                                request), Rora restarted, then Remove from this phone
//   offline   --thread=<id> --tile=<regex>       A6: a photo sent with Wi-Fi and data off, then back on
//   playback  --thread=<id> --message=<id>       A5: play, seek and the save action (share sheet opened, then closed)
// The tile is matched against the photo picker tile's description (date, time, kind; no file content is read).
// Usage: node mw-case.mjs <case> <out.json> [options]
import { writeFileSync } from 'node:fs';
import { Device, adb, hhmmss, logger, restartRora, sleep, topActivity, ui } from './mw-common.mjs';

const [CASE, OUT] = process.argv.slice(2);
const opt = (name, fallback = null) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : fallback; };
const THREAD = opt('thread');
const out = { case: CASE, started: new Date().toISOString(), options: Object.fromEntries(process.argv.slice(4).map((a) => a.replace(/^--/, '').split('='))), steps: [] };
const log = logger(out);
const dev = new Device(out);
const tileMatch = () => { const re = new RegExp(opt('tile')); return (n) => re.test(n['content-desc'] || ''); };
const settled = (rows) => rows.length > 0 && rows.every((r) => r.state === 'sent' && !r.status && /shown|ready rs[1-4]/.test(r.media || ''));
const tap = (pt) => adb('shell', 'input', 'tap', String(pt.x), String(pt.y));
const centre = async (expr) => JSON.parse(await dev.ev(`JSON.stringify((() => { const el = ${expr}; if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
const network = (on) => { adb('shell', 'svc', 'wifi', on ? 'enable' : 'disable'); adb('shell', 'svc', 'data', on ? 'enable' : 'disable'); };

// The row's menu by real taps on that row's own controls: a short tap on the cue's words selects the row (never a
// long press: 7 Oct incident), then its own "Message actions" (the row's details > summary), then the item whose
// text is `item` in that row's own menu.
async function rowMenu(cue, item) {
  const R = `[...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].find((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(cue)}))`;
  await dev.ev(`(${R})?.querySelector('.main-chat-text')?.scrollIntoView({ block: 'center' })`);
  await sleep(600);
  const w = await centre(`(${R})?.querySelector('.main-chat-text')`);
  if (!w) return 'row not on screen';
  tap(w);
  await sleep(800);
  // A tall row (a video) puts its menu button far above its words: bring the button itself on screen.
  await dev.ev(`(${R})?.querySelector(':scope > details.rora-msg-actions > summary')?.scrollIntoView({ block: 'center' })`);
  await sleep(600);
  const t = await centre(`(${R})?.querySelector(':scope > details.rora-msg-actions > summary')`);
  if (!t) return 'no Message actions button';
  tap(t);
  await sleep(800);
  const it = await centre(`[...((${R})?.querySelectorAll(':scope > details.rora-msg-actions .rora-msg-actions-popover button') || [])].find((b) => b.textContent.trim() === ${JSON.stringify(item)})`);
  if (!it) return `no "${item}" item; items: ` + JSON.stringify(await dev.ev(`[...((${R})?.querySelectorAll(':scope > details.rora-msg-actions .rora-msg-actions-popover button') || [])].map((b) => b.textContent.trim())`));
  tap(it);
  return 'tapped';
}

try {
  await dev.connect();
  if (CASE === 'start-dm') {
    const r = await dev.startDm(opt('with', 'rora'));
    log('conversation opened through contact search', r);
    const thread = r.threadId || await dev.ev(`(() => { const r = document.querySelector('.main-thread-row.is-selected'); const f = r && Object.keys(r).find((k) => k.startsWith('__reactFiber$')); return f ? String(r[f]?.key) : null; })()`);
    out.threadId = thread;
    const cue = `[8B test] MW open ${hhmmss()}`;
    dev.track.cues.push(cue);
    const t0 = await dev.typeAndSend(cue, { realTap: true });
    await dev.watch(cue, t0, { done: (rows) => rows.length === 1 && rows[0].state === 'sent', timeoutMs: 20000, log });
    await sleep(1500);
    log('server copies (expected one)', { copies: await dev.serverCopies(thread, cue) });
  } else if (CASE === 'photo' || CASE === 'video') {
    log('conversation', { open: await dev.openThread(THREAD) });
    const att = await dev.attachViaPicker(tileMatch());
    log('chosen in the photo picker', att);
    if (att.result !== 'attached') throw new Error('attach failed');
    const label = CASE === 'photo' ? 'A2 photo' : 'A3 video';
    const cue = `[8B test] MW ${label} ${hhmmss()}`;
    out.cue = cue;
    dev.track.cues.push(cue);
    const t0 = await dev.typeAndSend(cue, { realTap: true });
    out.sendTapAt = new Date().toISOString();
    log('send tapped', { cue });
    const during = Number(opt('text-during', 0));
    let textCue = null;
    if (during) {
      await sleep(during);
      textCue = `${cue} text`;
      dev.track.cues.push(textCue);
      const t2 = await dev.typeAndSend(textCue, { realTap: true });
      log('A6 text sent while the media is checked', { cue: textCue, msAfterMediaTap: t2 - t0 });
    }
    if (opt('restart') === 'after-confirm') {
      const t = Date.now();
      while (Date.now() - t < 30000 && !dev.netSince(0).some((e) => e.kind === 'send' && e.status)) await sleep(100);
      await dev.watch(cue, t0, { done: (rows) => rows.some((r) => r.state === 'sent'), timeoutMs: 8000, log });
      log('send answered; Rora restarted while the server checks', { send: dev.net.filter((e) => e.kind === 'send').map(({ status, op, answeredMs, summary }) => ({ status, op, answeredMs, summary })) });
      await restartRora(dev);
      log('after restart', { open: await dev.openThread(THREAD) });
    }
    await dev.watch(cue, t0, { done: (rows) => settled(rows.filter((r) => r.caption === cue)) && (!textCue || rows.some((r) => r.caption === textCue && r.state === 'sent')), timeoutMs: Number(opt('timeout', 120000)), log });
    out.settledAt = new Date().toISOString();
    await sleep(1000);
    log('server copies (expected one each)', { media: await dev.serverCopies(THREAD, cue).then((c) => c.filter((x) => true)), text: textCue ? await dev.serverCopies(THREAD, textCue) : undefined });
  } else if (CASE === 'remove') {
    log('conversation', { open: await dev.openThread(THREAD) });
    const att = await dev.attachViaPicker(tileMatch());
    log('chosen in the photo picker', att);
    if (att.result !== 'attached') throw new Error('attach failed');
    let paused = null;
    dev.s.on((m) => { if (m.method === 'Fetch.requestPaused' && !paused) paused = { at: new Date().toISOString().slice(11, 23) + 'Z', method: m.params.request.method }; });
    await dev.s.send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/messages/send*', requestStage: 'Request' }] });
    const cue = `[8B test] MW A6 remove ${hhmmss()}`;
    out.cue = cue;
    dev.track.cues.push(cue);
    const t0 = await dev.typeAndSend(cue, { realTap: true });
    const t = Date.now();
    while (Date.now() - t < 8000 && !paused) await sleep(100);
    log('send held on the phone before it left (never reaches the server)', { paused });
    await dev.watch(cue, t0, { timeoutMs: 2500, log });
    await restartRora(dev);
    log('after restart', { open: await dev.openThread(THREAD) });
    await dev.watch(cue, t0, { done: (rows) => rows.some((r) => r.failLabel), timeoutMs: 20000, log });
    log('Remove from this phone', { result: await rowMenu(cue, 'Remove from this phone') });
    await sleep(900);
    const confirm = await centre(`[...([...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].find((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(cue)}))?.querySelectorAll(':scope > details.rora-msg-actions .rora-msg-actions-popover button') || [])].find((b) => b.textContent.trim() === 'Confirm delete')`);
    if (confirm) tap(confirm);
    log('Confirm delete', { result: confirm ? 'tapped' : 'not shown' });
    await dev.watch(cue, t0, { done: (rows) => rows.length === 0, timeoutMs: 15000, log });
    log('composer after removal', { text: await dev.ev(`document.querySelector('.main-chat-compose textarea')?.value || ''`), files: await dev.ev(`document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]').length`) });
    log('server copies (expected none)', { copies: await dev.serverCopies(THREAD, cue) });
    // Leaves the composer empty (the returned caption is this harness's cue).
    await dev.ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ''); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  } else if (CASE === 'offline') {
    log('conversation', { open: await dev.openThread(THREAD) });
    network(false);
    log('network off', { pageOffline: await dev.until(`!navigator.onLine`, 20000) });
    const att = await dev.attachViaPicker(tileMatch());
    log('chosen in the photo picker (offline)', att);
    if (att.result !== 'attached') { network(true); throw new Error('attach failed'); }
    const cue = `[8B test] MW A6 offline ${hhmmss()}`;
    out.cue = cue;
    dev.track.cues.push(cue);
    const t0 = await dev.typeAndSend(cue, { realTap: true });
    await dev.watch(cue, t0, { timeoutMs: 10000, log });
    network(true);
    log('network on', { pageOnline: await dev.until(`navigator.onLine`, 30000) });
    await dev.watch(cue, t0, { done: settled, timeoutMs: 120000, log });
    await sleep(1000);
    log('server copies (expected one)', { copies: await dev.serverCopies(THREAD, cue) });
  } else if (CASE === 'playback') {
    const MSG = opt('message');
    log('conversation', { open: await dev.openThread(THREAD) });
    const V = `document.querySelector('[data-message-id="${MSG}"] .main-chat-attachment-video video')`;
    await dev.ev(`document.querySelector('[data-message-id="${MSG}"]')?.scrollIntoView({ block: 'center' })`);
    await sleep(1500);
    const info = () => dev.ev(`JSON.stringify((() => { const v = ${V}; if (!v) return null; return { state: v.getAttribute('data-media-state'), readyState: v.readyState, paused: v.paused, t: Number(v.currentTime.toFixed(2)), duration: Number((v.duration || 0).toFixed(2)), error: v.error ? v.error.code : null, w: v.videoWidth, h: v.videoHeight, buffered: v.buffered.length ? Number(v.buffered.end(v.buffered.length - 1).toFixed(2)) : 0 }; })())`).then((x) => JSON.parse(x));
    log('video before play', { video: await info() });
    const t0 = dev.ms();
    const c = await centre(V);
    tap(c);
    await sleep(700);
    if ((await info())?.paused) { tap(c); await sleep(700); }
    const samples = [];
    for (let i = 0; i < 8; i += 1) { samples.push(await info()); await sleep(500); }
    log('playing (real tap on the player)', { samples });
    await dev.ev(`(() => { const v = ${V}; window.__seeked = null; v.addEventListener('seeked', () => { window.__seeked = Number(v.currentTime.toFixed(2)); }, { once: true }); v.currentTime = Math.max(0, v.duration * 0.6); })()`);
    await sleep(1500);
    log('seek to 60%', { seeked: await dev.ev('window.__seeked'), video: await info() });
    await sleep(1500);
    log('after seek', { video: await info() });
    await dev.ev(`${V}?.pause()`);
    log('media requests while playing', { requests: dev.netSince(t0).filter((e) => e.kind === 'media').map(({ at, status, range, contentRange, contentType, acceptRanges, bytes, failed, type }) => ({ at, status, range, contentRange, contentType, acceptRanges, bytes, failed, type })) });
    const cue = await dev.ev(`(document.querySelector('[data-message-id="${MSG}"] .main-chat-text')?.textContent || '').trim()`);
    if (cue.startsWith('[8B test]')) {
      // Save on Android: Rora's own Export attachment panel downloads the file, then "Share or save a copy" hands it
      // to the system share sheet; the sheet is closed with Back (nothing is saved anywhere).
      log('Save file (row menu)', { menu: await rowMenu(cue, 'Save file') });
      const PANEL = `document.querySelector('.rora-device-panel[aria-label="Export attachment"]')`;
      await dev.until(`[...(${PANEL}?.querySelectorAll('button') || [])].some((b) => b.textContent.trim() === 'Share or save a copy')`, 20000);
      log('export panel', JSON.parse(await dev.ev(`JSON.stringify((() => { const p = ${PANEL}; return p ? { status: p.querySelector('[role="status"]')?.textContent || null, buttons: [...p.querySelectorAll('button')].map((b) => b.textContent.trim()) } : null; })())`)));
      const sp = await centre(`[...(${PANEL}?.querySelectorAll('button') || [])].find((b) => b.textContent.trim() === 'Share or save a copy')`);
      if (sp) {
        tap(sp);
        await sleep(3000);
        const sheet = topActivity();
        log('system share sheet', { top: sheet, packages: ui.packages().slice(0, 4) });
        ui.cleanup();
        if (sheet && !/com\.rorasocial\.app/.test(sheet)) { adb('shell', 'input', 'keyevent', '4'); await sleep(1500); }
      }
      log('sheet closed (Back)', { top: topActivity(), panelOpen: await dev.ev(`Boolean(${PANEL})`) });
    } else log('save action skipped', { reason: 'not a harness message' });
  } else throw new Error(`unknown case ${CASE}`);
} catch (err) { out.error = String(err?.stack || err); console.log('ERROR', out.error); }
finally {
  try { if (CASE === 'offline') network(true); } catch { /* */ }
  try { await dev.s?.send('Fetch.disable'); } catch { /* */ }
  out.network = dev.net.map(({ t, ...e }) => e);
  out.ended = new Date().toISOString();
  ui.cleanup();
  dev.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
