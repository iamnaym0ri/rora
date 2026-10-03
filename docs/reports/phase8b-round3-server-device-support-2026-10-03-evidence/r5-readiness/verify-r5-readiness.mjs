#!/usr/bin/env node
/**
 * verify-r5-readiness.mjs: r5 activation-readiness checklist for a published phone branch.
 *
 * Contract: docs/mobile/phase8b-notification-contract-v2.md revision r5
 * (commit 41dc583d, sha256 041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a).
 * Sections checked: §2 eligible client minimum, §3 bindingPath, §4 binding route, §6 badge
 * `account`, §7 bridge table + JS rules 0-10 + Android/iOS lists, §8 boundaries.
 *
 * READ-ONLY. Every file comes from `git show <ref>:<path>`; files are located with
 * `git ls-tree -r --name-only <ref>` (no path is assumed). Nothing is fetched, built,
 * checked out or written in the repository.
 *
 * Usage:
 *   node verify-r5-readiness.mjs <ref> [--repo <path>] [--server-ref <ref>]
 *        [--out <file.json>] [--text] [--no-exec]
 *
 *   <ref>          the published phone branch, e.g. origin/android/phase8b-device-testing
 *   --repo         default /home/iamnaym0ri/projects/rora-p8b-r3
 *   --server-ref   where the server's category builder is read from (default origin/main)
 *   --out          write the JSON checklist here (default: JSON on stdout)
 *   --text         also print a human-readable table (stderr when --out is absent)
 *   --no-exec      skip the behavioural probes (see below)
 *
 * Statuses: PASS, FAIL, NOT FOUND, REVIEW (heuristic match, or a human must confirm), INFO.
 * Every item carries file + line numbers + short matched lines.
 *
 * Behavioural probes (default on): the ref's own pure JS modules (sessionBoundary.js,
 * pushReconciler.js, notificationBridge.js and any module that calls /push/badge) are
 * copied into a temp dir with every other import replaced by a recording stub (Capacitor,
 * axios, RoraDevice...), then exercised in a child `node --permission` process (fs reads
 * limited to that dir, no child processes, 20 s timeout). Results appear as `probe.*` items
 * and override a static PASS when they disagree. A probe that cannot load reports REVIEW.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ─── arguments ──────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const flag = (name) => argv.includes(name);
const REF = argv.find((a, i) => !a.startsWith('--') && !['--repo', '--server-ref', '--out'].includes(argv[i - 1]));
const REPO = opt('--repo', '/home/iamnaym0ri/projects/rora-p8b-r3');
const SERVER_REF = opt('--server-ref', 'origin/main');
const OUT = opt('--out', null);
const TEXT = flag('--text');
const EXEC = !flag('--no-exec');
if (!REF) { console.error('usage: node verify-r5-readiness.mjs <ref> [--repo P] [--server-ref R] [--out F] [--text] [--no-exec]'); process.exit(2); }

// ─── git access (read-only) ─────────────────────────────────────────────────
const git = (args) => execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const SHA = git(['rev-parse', `${REF}^{commit}`]).trim();
const SUBJECT = git(['log', '-1', '--format=%h %cI %s', SHA]).trim();
const ALL = git(['ls-tree', '-r', '--name-only', SHA]).split('\n').filter(Boolean);
const cache = new Map();
function show(p, ref = SHA) {
  const key = `${ref}:${p}`;
  if (!cache.has(key)) {
    try { cache.set(key, git(['show', key])); } catch { cache.set(key, null); }
  }
  return cache.get(key);
}
const isTest = (p) => /(\.test\.|\.spec\.|\.proof\.|\/tests?\/|__tests__|\/Tests\/|Fixtures)/.test(p);
const APP = ALL.filter((p) => p.startsWith('rora-frontend/') && !isTest(p) && !p.includes('/node_modules/'));
const SRC = APP.filter((p) => p.startsWith('rora-frontend/src/') && /\.(m?js|jsx)$/.test(p));
const ANDROID = APP.filter((p) => p.startsWith('rora-frontend/android/app/src/main/') && /\.(java|kt|xml)$/.test(p) && !p.includes('/res/'));
const IOS = APP.filter((p) => p.startsWith('rora-frontend/ios/') && p.endsWith('.swift'));
const base = (p) => p.split('/').pop();
function locate(name, pool = SRC, prefer = 'rora-frontend/src/platform/') {
  const hits = pool.filter((p) => base(p) === name);
  hits.sort((a, b) => (b.startsWith(prefer) ? 1 : 0) - (a.startsWith(prefer) ? 1 : 0));
  return hits[0] || null;
}
function grepFiles(pool, re) { return pool.filter((p) => { const t = show(p); return t != null && re.test(t); }); }

// ─── text helpers ───────────────────────────────────────────────────────────
const linesOf = (t) => (t == null ? [] : t.split('\n'));
const snip = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 170);
const lineAt = (text, idx) => text.slice(0, idx).split('\n').length;
function find(text, re) {
  if (text == null) return [];
  const out = [];
  linesOf(text).forEach((l, i) => { if (re.test(l)) out.push({ line: i + 1, text: snip(l) }); });
  return out;
}
const ev = (hits, max = 4) => hits.slice(0, max).map((h) => `L${h.line}: ${h.text}`);
const lns = (hits) => [...new Set(hits.map((h) => h.line))].sort((a, b) => a - b);

/** Index of the brace that closes the block opened at the first `{` at or after `from`. Skips strings and comments. */
function blockEnd(text, from) {
  let i = text.indexOf('{', from);
  if (i < 0) return -1;
  let depth = 0;
  for (; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '/' && n === '/') { i = text.indexOf('\n', i); if (i < 0) return -1; continue; }
    if (c === '/' && n === '*') { i = text.indexOf('*/', i + 2); if (i < 0) return -1; i += 1; continue; }
    if (c === '"' || c === "'" || c === '`') {
      if (c === '"' && text.startsWith('"""', i)) { const e = text.indexOf('"""', i + 3); if (e < 0) return -1; i = e + 2; continue; }
      for (i++; i < text.length && text[i] !== c; i++) { if (text[i] === '\\') i++; if (c !== '`' && text[i] === '\n') break; }
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}
/** Function (or method) bodies whose declaration matches `name`, in JS, Java or Swift. */
function bodies(text, name, lang) {
  if (text == null) return [];
  const N = typeof name === 'string' ? name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : name.source;
  const decl = {
    js: new RegExp(`(?:function\\s*\\*?\\s*(?:${N})\\s*\\(|(?:const|let|var)\\s+(?:${N})\\s*=\\s*(?:async\\s*)?(?:\\([^)]*\\)|[A-Za-z_$][\\w$]*)\\s*=>|(?:^|[\\s,{])(?:async\\s+)?(?:${N})\\s*\\([^)]*\\)\\s*\\{|(?:^|[\\s,{])(?:${N})\\s*:\\s*(?:async\\s*)?(?:function\\b|\\([^)]*\\)\\s*=>|[A-Za-z_$][\\w$]*\\s*=>))`, 'gm'),
    java: new RegExp(`(?:public|private|protected|static|final|synchronized|\\s)+[\\w<>\\[\\],. ]+\\s+(?:${N})\\s*\\([^)]*\\)\\s*(?:throws [\\w., ]+)?\\{`, 'gm'),
    swift: new RegExp(`func\\s+(?:${N})\\s*[(<]`, 'gm'),
  }[lang];
  const nameRe = new RegExp(`(?:${N})\\s*(?:[(:=<]|$)`);
  const out = [];
  let m;
  while ((m = decl.exec(text))) {
    const rel = m[0].search(nameRe);
    const start = m.index + Math.max(0, rel);
    let end;
    if (/=>\s*$/.test(m[0])) {
      // `const f = (…) =>` / `f: (…) =>`: a block, or an expression body that ends with its line.
      const after = m.index + m[0].length + text.slice(m.index + m[0].length).match(/^\s*/)[0].length;
      end = text[after] === '{' ? blockEnd(text, after) : exprEnd(text, after);
    } else {
      // function / method / Java / Swift: skip the balanced parameter list, then the body's `{`.
      const open = text.indexOf('(', start);
      const close = open < 0 ? -1 : parenEnd(text, open);
      if (close < 0) continue;
      const tail = text.slice(close + 1, close + 200);
      const arrow = tail.match(/^\s*=>\s*/);
      if (arrow) {
        const after = close + 1 + arrow[0].length;
        end = text[after] === '{' ? blockEnd(text, after) : exprEnd(text, after);
      } else {
        const brace = text.indexOf('{', close);
        if (brace < 0 || /;/.test(text.slice(close, brace))) continue; // a call or a declaration without a body
        end = blockEnd(text, brace);
      }
    }
    if (end < 0) continue;
    const word = (text.slice(start).match(/^[A-Za-z_$][\w$]*/) || [''])[0];
    if (KEYWORDS.has(word)) continue;
    out.push({ start: lineAt(text, start), end: lineAt(text, end), text: text.slice(start, end + 1) });
  }
  return out;
}
const COMMON_CALLS = new Set(['notificationBindingStatus', 'put', 'resolve', 'reject', 'getContext', 'getApplicationContext', 'start', 'run', 'getString', 'optString', 'equals', 'load', 'getData', 'opt', 'async', 'resume', 'dataTask', 'setValue', 'map', 'flatMap', 'jsonObject', 'url', 'trusted', 'isEmpty', 'matcher', 'matches', 'toString', 'valueOf', 'format', 'get', 'set']);
const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'do', 'try', 'guard', 'synchronized', 'with', 'new', 'await', 'typeof', 'function', 'super', 'this']);
/** End (inclusive) of an arrow's expression body starting at `from`: a top-level `;`, `,`, closing bracket or line end. */
function exprEnd(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '/' && n === '/') { const e = text.indexOf('\n', i); if (e < 0) return text.length - 1; i = e - 1; continue; }
    if (c === '/' && n === '*') { const e = text.indexOf('*/', i + 2); if (e < 0) return text.length - 1; i = e + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) return i - 1; depth--; }
    else if (depth === 0 && (c === ';' || c === ',')) return i - 1;
    else if (depth === 0 && c === '\n') { const rest = text.slice(i + 1).match(/^\s*(\S)/); if (!rest || !/[.?:&|+\-*/=>]/.test(rest[1])) return i - 1; }
  }
  return text.length - 1;
}
/** Index of the `)` matching the `(` at `open`, skipping strings. */
function parenEnd(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') { for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++; continue; }
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return i; }
  }
  return -1;
}
const body = (text, name, lang) => bodies(text, name, lang).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0] || null;
/** Lines of a body that match `re`, numbered in the file. */
function inBody(b, re) {
  if (!b) return [];
  return linesOf(b.text).map((l, i) => ({ line: b.start + i, text: snip(l), raw: l })).filter((h) => re.test(h.raw));
}
/** Innermost function body (by name pattern) that contains file line `line`. */
function enclosing(text, line, lang = 'js') {
  const all = bodies(text, /[A-Za-z_$][\w$]*/, lang).filter((b) => b.start <= line && b.end >= line);
  all.sort((a, b) => (a.end - a.start) - (b.end - b.start));
  const b = all[0];
  if (!b) return null;
  const m = b.text.match(/(?:function\s*\*?\s*|(?:const|let|var)\s+|func\s+)?([A-Za-z_$][\w$]*)\s*(?:=|\(|:|<)/);
  return { name: m ? m[1] : '?', ...b };
}
/** Balanced argument text of each call to `callee(` in text (one entry per call). */
function calls(text, callee) {
  if (text == null) return [];
  const re = new RegExp(callee.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(', 'g');
  const out = [];
  let m;
  while ((m = re.exec(text))) {
    let depth = 0, i = m.index + m[0].length - 1;
    for (; i < text.length; i++) { if (text[i] === '(') depth++; else if (text[i] === ')') { depth--; if (depth === 0) break; } }
    out.push({ line: lineAt(text, m.index), args: text.slice(m.index + m[0].length, i).trim(), text: snip(linesOf(text)[lineAt(text, m.index) - 1]) });
  }
  return out;
}

// ─── result collection ──────────────────────────────────────────────────────
const results = [];
function item(id, scope, requirement, status, { file = null, hits = [], evidence = null, note = null, contract = null } = {}) {
  results.push({ id, scope, requirement, contract, status, file, lines: lns(hits), evidence: evidence || ev(hits), note });
}
const PASS = 'PASS', FAIL = 'FAIL', NF = 'NOT FOUND', REVIEW = 'REVIEW', INFO = 'INFO';
const CLEARING = ['logout', 'account_change', 'restricted'];
const REASONS = ['logout', 'account_change', 'restricted', 'session_ended', 'session_start'];
const BINDING_PATH = '/rora/main/push/display/binding';
const lit = (s) => new RegExp(`['"\`]${s}['"\`]`);

// ─── files ──────────────────────────────────────────────────────────────────
const F = {
  boundary: locate('sessionBoundary.js'), reconciler: locate('pushReconciler.js'), bridge: locate('notificationBridge.js'),
  controller: locate('pushController.js'), device: locate('roraDevice.js'), requests: locate('accountRequests.js'),
  badgeRefresh: locate('badgeRefresh.js'), badgeSync: locate('badgeSync.js'), auth: locate('Auth.jsx', SRC, 'rora-frontend/src/'),
  axios: locate('axios.jsx', SRC, 'rora-frontend/src/'), bridgeJsx: locate('NativePlatformBridge.jsx'), pushTap: locate('pushTap.js'),
  lifecycle: locate('lifecycleRecovery.js'),
};
const T = Object.fromEntries(Object.entries(F).map(([k, p]) => [k, p ? show(p) : null]));
const badgeCallers = SRC.filter((p) => find(show(p), /['"`][^'"`]*\/push\/badge['"`]/).some((h) => !/^(\/\/|\*|\/\*)/.test(h.text)));
const androidPluginFile = grepFiles(ANDROID.filter((p) => /\.(java|kt)$/.test(p)), /@CapacitorPlugin\s*\(\s*name\s*=\s*"RoraDevice"/)[0] || null;
const androidJava = ANDROID.filter((p) => /\.(java|kt)$/.test(p));
const messagingFiles = grepFiles(androidJava, /extends\s+(?:Firebase)?MessagingService\b|:\s*(?:Firebase)?MessagingService\(\)/);
const manifest = ANDROID.find((p) => p.endsWith('app/src/main/AndroidManifest.xml')) || null;
const iosPluginClass = grepFiles(IOS, /class\s+RoraDevicePlugin\b/)[0] || null;
const iosPluginFiles = grepFiles(IOS, /(class|extension)\s+RoraDevicePlugin\b/);
const nseFile = grepFiles(IOS, /:\s*UNNotificationServiceExtension\b/)[0] || null;
const nseDir = nseFile ? nseFile.slice(0, nseFile.lastIndexOf('/') + 1) : null;
const nseFiles = nseDir ? IOS.filter((p) => p.startsWith(nseDir)) : [];
const iosStoreFile = grepFiles(IOS, /struct\s+RoraNotificationCredential\b|enum\s+RoraNotificationStore\b/)[0] || null;
const categoryFiles = grepFiles(IOS, /UNNotificationCategory\s*\(|setNotificationCategories/);
const files = { ...F, badgeCallers, androidPlugin: androidPluginFile, androidMessagingService: messagingFiles, androidManifest: manifest,
  iosPluginClass, iosPluginFiles, iosNse: nseFile, iosNseFiles: nseFiles, iosCredentialStore: iosStoreFile, iosCategoryRegistration: categoryFiles };

// ══════════════════════════════════════════════════════════════════════════
// SHARED JS (Android owns it; both phones ship it)
// ══════════════════════════════════════════════════════════════════════════
{ // §7 rule 0: sessionBoundary.reset(next, { reason }) hands the reason to observers
  const t = T.boundary;
  const b = body(t, 'reset', 'js');
  if (!t || !b) item('js.boundary.reason', 'shared', 'sessionBoundary.reset(nextAccount, { reason }) passes the reason to observers', NF, { file: F.boundary, contract: '§7 rule 0' });
  else {
    const sig = inBody(b, /reset\s*\(/).slice(0, 1);
    const reasonParam = /reset\s*\(\s*[^,)]+,\s*[^)]*reason/.test(sig[0]?.raw || '') || /reset\s*\([^)]*\{\s*reason/.test(b.text.split('\n')[0]);
    const toObservers = inBody(b, /callback\s*\(|observer|\(\s*\{[^}]*reason/).filter((h) => /reason/.test(h.raw));
    item('js.boundary.reason', 'shared', 'sessionBoundary.reset(nextAccount, { reason }) passes the reason to observers',
      reasonParam && toObservers.length ? PASS : FAIL,
      { file: F.boundary, hits: [...sig, ...toObservers], contract: '§7 rule 0', note: reasonParam ? (toObservers.length ? null : 'reason accepted but not visibly passed to observers') : 'reset() takes no reason (r4 shape)' });
  }
}
{ // §7 rule 0: the five reasons at the boundary call sites
  const resetCallFiles = SRC.filter((p) => /nativeSessionBoundary\.reset\s*\(/.test(show(p) || ''));
  const resets = resetCallFiles.flatMap((p) => calls(show(p), 'nativeSessionBoundary.reset').map((c) => ({ ...c, file: p })));
  const pool = [F.auth, F.boundary, ...resetCallFiles].filter(Boolean);
  const present = Object.fromEntries(REASONS.map((r) => [r, pool.flatMap((p) => find(show(p), lit(r)).map((h) => ({ ...h, file: p })))]));
  const missing = REASONS.filter((r) => !present[r].length);
  const noReason = resets.filter((c) => !/,|reason/.test(c.args) || /^\s*$/.test(c.args));
  const evidence = [
    ...resets.map((c) => `${base(c.file)} L${c.line}: reset(${snip(c.args).slice(0, 110)})`),
    ...REASONS.map((r) => present[r].length ? `'${r}': ${base(present[r][0].file)} L${present[r][0].line}` : `'${r}': absent`),
  ];
  item('js.auth.reasons', 'shared', "Boundary resets carry reasons logout / account_change / restricted / session_ended / session_start",
    missing.length || noReason.length ? FAIL : PASS,
    { file: F.auth, hits: resets.filter((c) => c.file === F.auth), evidence, contract: '§7 rule 0',
      note: [missing.length ? `missing reasons: ${missing.join(', ')}` : null, noReason.length ? `${noReason.length} reset call(s) pass no reason` : null].filter(Boolean).join('; ') || null });
  // logout() → 'logout'; refreshUser restriction → 'restricted'
  const lo = body(T.auth, 'logout', 'js');
  const loHits = inBody(lo, lit('logout'));
  item('js.auth.logoutReason', 'shared', "Explicit logout() resets with reason 'logout' (clears)", !lo ? NF : loHits.length ? PASS : FAIL,
    { file: F.auth, hits: loHits.length ? loHits : inBody(lo, /reset\s*\(|setAuthedUser\s*\(/), contract: '§7 rule 0, rule 4' });
  const ru = body(T.auth, 'refreshUser', 'js');
  const ruHits = inBody(ru, lit('restricted'));
  item('js.auth.restrictedReason', 'shared', "Confirmed-restriction branch of refreshUser resets with reason 'restricted'", !ru ? NF : ruHits.length ? PASS : FAIL,
    { file: F.auth, hits: ruHits.length ? ruHits : inBody(ru, /reset\s*\(/), contract: '§7 rule 0' });
}
{ // §8: a web-session 401/440 is not a notification boundary (setAuthedUser(null) ⇒ session_ended)
  const t = T.auth;
  const sau = body(t, 'setAuthedUser', 'js');
  const nullCalls = calls(t, 'setAuthedUser').filter((c) => /^null\b/.test(c.args));
  const ctx = (line) => linesOf(t).slice(Math.max(0, line - 10), line).join('\n');
  const rows = nullCalls.map((c) => {
    const fn = enclosing(t, c.line);
    const sessionEnd = /\b(401|440)\b|shouldInvalidateAuthedSession|onSessionTimeout|session=expired/.test(ctx(c.line) + (fn?.text.slice(0, 400) || ''));
    const clearingArg = CLEARING.find((r) => lit(r).test(c.args));
    return { ...c, fn: fn?.name || '?', sessionEnd, clearingArg };
  });
  const bad = rows.filter((r) => r.clearingArg && r.fn !== 'logout');
  // A 401-vs-440 split that maps one of them to a clearing reason anywhere in shared JS.
  const splitHits = [F.auth, F.axios, F.bridgeJsx, F.lifecycle, F.reconciler, F.bridge, F.boundary].filter(Boolean)
    .flatMap((p) => find(show(p), /\b(401|440)\b/).filter((h) => !/^(\/\/|\*|\/\*)/.test(h.text)).filter((h) => CLEARING.some((r) => lit(r).test(h.text)) || /clearNotificationState|notifications\.clear\(/.test(h.text)).map((h) => ({ ...h, file: p })));
  const sessionEndedInAuth = find(t, lit('session_ended'));
  let status, note;
  if (!t) { status = NF; }
  else if (bad.length || splitHits.length) { status = FAIL; note = 'a web-session end (401/440) is mapped to a clearing reason or a direct clear'; }
  else if (!sessionEndedInAuth.length) { status = FAIL; note = find(t, /reason\s*:/).length ? "no r5 'session_ended' reason; this branch uses its own reasons for 401/440 (what they do: probe.events.semantics)" : "no reason at all: a 401/440 session end reaches reset() exactly like a logout and the observer clears"; }
  else if (sau && inBody(sau, lit('session_ended')).length) { status = PASS; note = "setAuthedUser derives 'session_ended' for a null account; verify no caller overrides it (listed)"; }
  else { status = REVIEW; note = "'session_ended' exists but is not derived inside setAuthedUser; check each 401/440 caller below"; }
  item('js.auth.sessionEndKeepsEnrollment', 'shared', 'A generic web-session 401/440 never clears notification state (reason session_ended → binding check only)', status,
    { file: F.auth, contract: '§8 rule, §7 rule 0',
      hits: [...rows, ...sessionEndedInAuth],
      evidence: [
        ...rows.map((r) => `L${r.line} in ${r.fn}${r.sessionEnd ? ' [401/440 path]' : ''}: setAuthedUser(${snip(r.args).slice(0, 80)})${r.clearingArg ? `  <-- '${r.clearingArg}'` : ''}`),
        ...splitHits.map((h) => `${base(h.file)} L${h.line}: ${h.text}  <-- 401/440 mapped to a clear`),
        ...ev(sessionEndedInAuth, 3).map((s) => `'session_ended' ${s}`),
      ], note });
  // 440 hook still routes to setAuthedUser(null) (no direct clear)
  const hook = find(T.axios, /onSessionTimeout/);
  item('js.axios.440hook', 'shared', '440 → window.onSessionTimeout → setAuthedUser(null) (same session_ended path, no direct clear)',
    hook.length ? (find(T.axios, /clearNotificationState|RoraDevice\./).length ? FAIL : PASS) : NF, { file: F.axios, hits: hook, contract: '§8' });
}
{ // §7 rule 0: pushReconciler reset mapping (static)
  const t = T.reconciler;
  const b = body(t, 'reset', 'js');
  if (!b) item('js.reconciler.resetMapping', 'shared', 'pushReconciler reset: session_ended → checkBinding(); session_start → nothing; logout/account_change/restricted → clear()', NF, { file: F.reconciler, contract: '§7 rule 0' });
  else {
    const usesReason = inBody(b, /reason/);
    const check = inBody(b, /checkBinding\s*(\?\.)?\s*\(/);
    const clear = inBody(b, /\.clear\s*\(|clear\s*\(\s*\)/);
    const ended = inBody(b, lit('session_ended')), started = inBody(b, lit('session_start'));
    const clearing = CLEARING.map((r) => [r, inBody(b, lit(r))]);
    const abort = inBody(b, /retire\s*\(|\.abort\s*\(/);
    let status, note = null;
    if (!usesReason.length) { status = FAIL; note = 'reset() ignores the reason and ' + (clear.length ? 'clears on every boundary (r4), including session end and every cold start' : 'never clears'); }
    else if (!check.length || !ended.length) { status = FAIL; note = 'no session_ended → checkBinding() branch'; }
    else if (!started.length && !clearing.every(([, h]) => h.length)) { status = REVIEW; note = 'reasons partly implicit (default branch); see probe.reconciler.*'; }
    else status = clear.length ? PASS : FAIL;
    item('js.reconciler.resetMapping', 'shared', 'pushReconciler reset: session_ended → checkBinding(); session_start → nothing; logout/account_change/restricted → clear()', status,
      { file: F.reconciler, hits: [...abort.slice(0, 1), ...usesReason.slice(0, 2), ...check, ...clear, ...ended, ...started], contract: '§7 rule 0, rule 4', note });
    item('js.reconciler.abortAlways', 'shared', 'reset always aborts in-flight registration work first', abort.length ? PASS : FAIL, { file: F.reconciler, hits: abort, contract: '§7 rule 0' });
  }
  const late = find(t, /boundary\.current\s*\(/);
  item('js.reconciler.lateStore', 'shared', 'A credential stored after a boundary change is cleared (late callbacks cannot cross accounts)',
    find(t, /!boundary\.current\([^)]*\)\s*\)\s*\{?\s*void\s+notifications\.clear|if\s*\(\s*!boundary\.current/).length ? PASS : late.length ? REVIEW : NF,
    { file: F.reconciler, hits: find(t, /!boundary\.current|notifications\.clear/), contract: '§8 (no resurrection)' });
}
{ // notificationBridge: checkNotificationBinding + compat + bindingPath
  const t = T.bridge;
  const cb = body(t, 'checkNotificationBinding', 'js');
  if (!cb) {
    item('js.bridge.checkBinding', 'shared', 'notificationBridge exports checkNotificationBinding(): RoraDevice.notificationBindingStatus(); revoked → clearNotificationState()', NF, { file: F.bridge, contract: '§7 rule 0' });
    item('js.bridge.compatFallback', 'shared', 'Compatibility: a shell without notificationBindingStatus (r4) falls back to clearNotificationState()', NF, { file: F.bridge, contract: '§7 rule 0 (compatibility rule)' });
  } else {
    const call = inBody(cb, /notificationBindingStatus/);
    const revoked = inBody(cb, lit('revoked'));
    const clears = inBody(cb, /clearNotificationState\s*\(/);
    item('js.bridge.checkBinding', 'shared', 'notificationBridge exports checkNotificationBinding(): RoraDevice.notificationBindingStatus(); revoked → clearNotificationState()',
      call.length && revoked.length && clears.length ? PASS : FAIL, { file: F.bridge, hits: [...call, ...revoked, ...clears], contract: '§7 rule 0' });
    const unimpl = inBody(cb, /UNIMPLEMENTED|not implemented|Unimplemented/);
    const typeofOnly = inBody(cb, /typeof\s+RoraDevice\.notificationBindingStatus/);
    const catchClear = /catch\s*(\([^)]*\))?\s*\{[^}]*clearNotificationState/.test(cb.text);
    let status = unimpl.length || catchClear ? PASS : FAIL;
    let note = unimpl.length ? null : catchClear ? 'every rejection clears (over-clears, privacy-safe)' : 'no path clears when the native method is missing';
    if (typeofOnly.length && !unimpl.length && !catchClear) { status = FAIL; note = "only a typeof test: Capacitor's registerPlugin proxy returns a function for every name; a missing native method shows up only as a rejection with code UNIMPLEMENTED"; }
    item('js.bridge.compatFallback', 'shared', 'Compatibility: a shell without notificationBindingStatus (r4) falls back to clearNotificationState()', status,
      { file: F.bridge, hits: [...unimpl, ...typeofOnly, ...inBody(cb, /catch/)], contract: '§7 rule 0 (compatibility rule)', note });
  }
  const st = body(t, 'storeNotificationCredential', 'js');
  const bp = inBody(st, /bindingPath/);
  const secretLeak = inBody(st, /conversationSecret\s*[:,]|\.\.\.display/).filter((h) => /setNotificationCredential|\.\.\.display/.test(h.raw) || /^\s*conversationSecret\s*:/.test(h.raw));
  item('js.bridge.bindingPathForwarded', 'shared', 'storeNotificationCredential forwards display.bindingPath to setNotificationCredential (never conversationSecret)',
    !st ? NF : bp.length && !secretLeak.length ? PASS : FAIL, { file: F.bridge, hits: [...bp, ...secretLeak, ...inBody(st, /setNotificationCredential\s*\(/)], contract: '§3, §7 rule 0',
      note: secretLeak.length ? 'conversationSecret may reach native' : bp.length ? null : 'bindingPath not forwarded (native binding check would answer unknown)' });
  const drop = find(t, /setNotificationCredential\s*\(\s*\{\s*credential\s*:\s*null\s*\}/);
  item('js.bridge.protocol1Drops', 'shared', "protocol 1 answer → setNotificationCredential({ credential: null })", drop.length ? PASS : NF, { file: F.bridge, hits: drop, contract: '§7 rule 3' });
}
{ // pushController wiring, roraDevice declaration, accountRequests
  const wired = find(T.controller, /checkBinding\s*:/);
  item('js.controller.checkBindingWired', 'shared', 'pushController passes checkBinding: checkNotificationBinding (with clear) into createPushReconciler',
    !T.controller ? NF : wired.some((h) => /checkNotificationBinding/.test(h.text)) ? PASS : wired.length ? REVIEW : FAIL, { file: F.controller, hits: [...wired, ...find(T.controller, /clear\s*:\s*clearNotificationState/)], contract: '§7 rule 0' });
  const decl = find(T.device, /notificationBindingStatus/);
  item('js.roraDevice.declared', 'shared', 'roraDevice.js declares notificationBindingStatus()', !T.device ? NF : decl.length ? PASS : FAIL, { file: F.device, hits: decl, contract: '§7 rule 0' });
  const r = T.requests;
  const onReset = find(r, /nativeSessionBoundary\.onReset\s*\(/), abort = find(r, /\.abort\s*\(\s*\)/), current = find(r, /nativeSessionBoundary\.current\s*\(/);
  item('js.accountRequests.lateAnswers', 'shared', 'accountRequests.js aborts in-flight requests on a boundary reset and rejects late answers (covers GET /push/badge)',
    !r ? NF : onReset.length && abort.length && current.length ? PASS : FAIL, { file: F.requests, hits: [...onReset, ...abort, ...current], contract: '§7 rule 0 (no badge resurrection)' });
  const caps = find(T.reconciler, /capabilities/);
  item('js.rule1.capabilities', 'shared', 'Registration sends capabilities from notificationCapabilities() (omitted when the method is missing)',
    caps.length && find(T.bridge, /notificationCapabilities/).length ? PASS : NF, { file: F.reconciler, hits: caps.slice(0, 3), contract: '§7 rule 1' });
  const v2 = find(T.pushTap, /PUSH_PAYLOAD_VERSIONS\s*=\s*\[[^\]]*['"]2['"]/);
  item('js.rule5.v2Accepted', 'shared', "Tap reader and foreground listener accept v '1' and '2'", v2.length ? PASS : NF, { file: F.pushTap, hits: v2, contract: '§7 rules 5-6' });
}
{ // Badge: account check, generation/order check, Android never calls, one scheduler
  const owners = badgeCallers;
  const perFile = owners.map((p) => {
    const t = show(p);
    const getLines = find(t, /\/push\/badge/).filter((h) => !/^(\/\/|\*|\/\*)/.test(h.text));
    const account = find(t, /String\s*\(\s*[\w$.?]*\.?account\s*\)\s*[!=]==?\s*(String\s*\()?\s*nativeSessionBoundary\.account\s*\(\s*\)|nativeSessionBoundary\.account\s*\(\s*\)\s*\)?\s*[!=]==?\s*String\s*\(\s*[\w$.?]*\.?account\s*\)/);
    const accountLoose = find(t, /\.account\b/).filter((h) => /nativeSessionBoundary|boundary\.account|currentAccount/.test(h.text));
    const genSrc = [[p, t], ...[F.badgeRefresh, F.badgeSync].filter((x) => x && x !== p).map((x) => [x, show(x)])];
    const gen = genSrc.flatMap(([gp, gt]) => find(gt, /nativeSessionBoundary\.(capture|current)\s*\(|boundary\.(capture|current)\s*\(|\+\+\s*\w*(seq|generation|request|latest|serial)\w*|(seq|generation|request|latest|serial)\w*\s*(\+\+|\+=\s*1)/i).map((h) => ({ ...h, text: gp === p ? h.text : `${base(gp)}: ${h.text}` })));
    const _unusedGen = find(t, /nativeSessionBoundary\.(capture|current)\s*\(|boundary\.(capture|current)\s*\(|\+\+\s*\w*(seq|generation|request|latest|serial)\w*|(seq|generation|request|latest|serial)\w*\s*(\+\+|\+=\s*1)/i);
    const fnOfGet = getLines.length ? enclosing(t, getLines[0].line) : null;
    const iosGuard = fnOfGet ? inBody(fnOfGet, /getPlatform\s*\(\s*\)\s*[!=]==?\s*['"]ios['"]|['"]ios['"]\s*[!=]==?\s*\w*[Pp]latform|isIos\b|isIOS\b|platform\s*[!=]==?\s*['"]ios['"]/) : [];
    return { p, t, getLines, account, accountLoose, gen, fnOfGet, iosGuard };
  });
  if (!owners.length) {
    item('js.badge.accountCheck', 'shared', "Badge answer applied only if String(data.account) === nativeSessionBoundary.account()", NF, { contract: '§6, §7 rule 0', note: 'no module calls /push/badge' });
  } else {
    for (const f of perFile) {
      item(`js.badge.accountCheck`, 'shared', "Badge answer applied only if String(data.account) === nativeSessionBoundary.account()",
        f.account.length ? PASS : f.accountLoose.length ? REVIEW : FAIL, { file: f.p, hits: f.account.length ? f.account : [...f.getLines, ...f.accountLoose], contract: '§6, §7 rule 0',
          note: f.account.length ? null : 'the /push/badge answer is applied without comparing its account to the account on screen' });
      item(`js.badge.ordering`, 'ios', 'Badge requests carry an ordering/generation check (an older or pre-boundary answer cannot win)',
        f.gen.length ? PASS : find(T.requests, /nativeSessionBoundary\.current/).length ? REVIEW : FAIL, { file: f.p, hits: f.gen, contract: '§6, §8',
          note: f.gen.length ? null : 'no generation/sequence check in the badge module; only accountRequests.js aborts on a boundary (no ordering between two in-flight badge reads)' });
      item(`js.badge.iosOnly`, 'android', 'Android makes no /push/badge call (the call is guarded to iOS)',
        f.iosGuard.length ? PASS : REVIEW, { file: f.p, hits: [...f.getLines, ...f.iosGuard], contract: '§7 rule 9 (r5)', note: f.iosGuard.length ? `guard in ${f.fnOfGet?.name}` : `no iOS guard found in ${f.fnOfGet?.name || 'the calling function'}; see probe.badge.android` });
    }
  }
  const schedulers = [F.badgeRefresh, F.badgeSync].filter(Boolean);
  const foregroundTriggers = SRC.flatMap((p) => find(show(p), /appStateChange|addListener\(\s*['"]resume['"]/).filter((h) => /badge|Badge|syncNotificationState/.test(linesOf(show(p)).slice(h.line - 1, h.line + 6).join(' '))).map((h) => ({ ...h, file: p })));
  let status = owners.length <= 1 && schedulers.length <= 1 ? PASS : FAIL;
  if (status === PASS && foregroundTriggers.length > 1) status = REVIEW;
  item('cross.badge.oneScheduler', 'cross', 'One owner of badge-refresh scheduling (no duplicate /push/badge callers or schedulers after integration)', status,
    { file: owners[0] || null, contract: '§7 rules 8-9',
      evidence: [`modules calling /push/badge: ${owners.map(base).join(', ') || 'none'}`, `scheduler modules present: ${schedulers.map(base).join(', ') || 'none'}`,
        ...foregroundTriggers.map((h) => `${base(h.file)} L${h.line}: ${h.text}`)],
      note: schedulers.length > 1 ? 'both badgeRefresh.js and badgeSync.js are present' : owners.length > 1 ? 'more than one module issues GET /push/badge' : null });
  const recheck = SRC.flatMap((p) => find(show(p), /checkNotificationBinding|checkBinding\s*\(/).map((h) => ({ ...h, file: p }))).filter((h) => !/pushReconciler|notificationBridge|pushController/.test(h.file));
  item('js.binding.foregroundRecheck', 'shared', 'While signed out, the binding is asked again at the next foreground (cooldown applies)',
    recheck.length ? REVIEW : (T.bridge && body(T.bridge, 'checkNotificationBinding', 'js') ? REVIEW : NF),
    { file: recheck[0]?.file || F.bridgeJsx, evidence: recheck.map((h) => `${base(h.file)} L${h.line}: ${h.text}`), contract: '§7 rule 0',
      note: recheck.length ? 'confirm it runs only while signed out and under the foreground cooldown' : 'no foreground caller of the binding check found outside the reconciler' });
}

// ══════════════════════════════════════════════════════════════════════════
// ANDROID NATIVE
// ══════════════════════════════════════════════════════════════════════════
{
  const pf = androidPluginFile, t = pf ? show(pf) : null;
  const all = androidJava.map((p) => ({ p, t: show(p) }));
  const m = body(t, 'notificationBindingStatus', 'java');
  item('android.bindingStatus.method', 'android', '@PluginMethod notificationBindingStatus() in the RoraDevice plugin', !pf ? NF : m ? PASS : NF,
    { file: pf, hits: m ? [{ line: m.start, text: snip(linesOf(m.text)[0]) }] : [], contract: '§7 table, Android r5' });
  // the request may live in a helper: gather every file/function that uses the binding path
  const bpUse = all.flatMap(({ p, t }) => find(t, /bindingPath|BINDING_PATH|display\/binding/).map((h) => ({ ...h, file: p })));
  const helperNames = m ? [...new Set([...m.text.slice(m.text.indexOf('{')).matchAll(/(?:\b[A-Z]\w+\.)?\b([a-z]\w+)\s*\(/g)].map((x) => x[1]).filter((n) => !COMMON_CALLS.has(n)))] : [];
  const related = m ? [m, ...all.flatMap(({ t }) => helperNames.flatMap((n) => bodies(t, n, 'java')))] : [];
  const relText = related.map((b) => b.text).join('\n');
  const statuses = ['active', 'expired', 'revoked', 'none', 'unknown'].filter((s) => new RegExp(`"${s}"`).test(relText));
  const codes = ['credential_revoked', 'credential_expired'].filter((s) => relText.includes(s) || all.some(({ t }) => (t || '').includes(`"${s}"`)));
  item('android.bindingStatus.mapping', 'android', 'Binding status: 200 → active, 401 credential_expired → expired, credential_revoked → revoked, no credential → none, else unknown',
    !m ? NF : statuses.length === 5 && codes.length === 2 ? PASS : FAIL, { file: pf, evidence: [`status literals: ${statuses.join(', ') || 'none'}`, `codes: ${codes.join(', ') || 'none'}`, ...ev(bpUse.map((h) => ({ ...h, text: `${base(h.file)}: ${h.text}` })), 4)], contract: '§4 binding route, §7 table' });
  const authz = /Authorization|Bearer/.test(relText) || bpUse.some((h) => { const tt = show(h.file); const b = enclosing(tt, h.line, 'java'); return b && /Authorization|Bearer/.test(b.text); });
  const timeout = /4000|4_000|BUDGET_MS|TimeUnit\.SECONDS\.toMillis\(4\)/.test(relText);
  item('android.bindingStatus.request', 'android', 'One GET apiOrigin + stored bindingPath with the stored bearer, 4 s', !m ? NF : bpUse.length && authz ? (timeout ? PASS : REVIEW) : FAIL,
    { file: pf, evidence: ev(bpUse.map((h) => ({ ...h, text: `${base(h.file)}: ${h.text}` })), 5), contract: '§7 table', note: !m ? null : timeout ? null : '4 s budget not visible in the method; confirm the helper' });
  // revoked clears natively before resolving
  if (m) {
    const L = linesOf(relText);
    const iRev = L.findIndex((l) => /credential_revoked|"revoked"/.test(l));
    const iClear = L.findIndex((l, i) => i >= Math.max(0, iRev - 2) && /NotificationCredentialStore\.clear|clearAll\s*\(|clearNotificationState\w*\s*\(|clearState\s*\(/.test(l));
    const iResolveRev = L.findIndex((l) => /call\.resolve/.test(l) && /revoked/.test(l));
    const iResolve = iResolveRev >= 0 ? iResolveRev : L.findIndex((l, i) => i > iRev && /call\.resolve/.test(l));
    const ok = iRev >= 0 && iClear >= 0 && (iResolve < 0 || iClear < iResolve);
    item('android.bindingStatus.revokedClears', 'android', 'revoked → native runs the clearNotificationState() cleanup before resolving', ok ? REVIEW : FAIL,
      { file: pf, evidence: [iRev >= 0 ? `revoked: ${snip(L[iRev])}` : 'no revoked branch', iClear >= 0 ? `clear: ${snip(L[iClear])}` : 'no clear call', iResolve >= 0 ? `resolve: ${snip(L[iResolve])}` : 'no resolve after revoked'],
        contract: '§7 table', note: ok ? 'textual order clear → resolve found; confirm the clear is synchronous (not posted) before call.resolve' : 'no native clear on revoked before resolving' });
    const guardA = L.slice(Math.max(0, iRev), iClear >= 0 ? iClear + 1 : iRev + 8).find((l) => /clearIf\s*\(|\.load\s*\([^)]*\)[^;]*\.(optString|getString)\(\s*"(credential|attachmentTag)"\s*\)[^;]*equals|equals\([^)]*current\.(optString|getString)\(\s*"(credential|attachmentTag)"/.test(l));
    item('android.bindingStatus.staleGuard', 'android', "A late 'revoked' for a replaced credential cannot clear the new binding (re-read stored tag/credential before clearing)",
      guardA ? PASS : FAIL, { file: pf, evidence: [guardA ? `guard: ${snip(guardA)}` : 'no re-read of the stored credential between the revoked answer and the clear'], contract: '§8 (late answers), lead check: late callbacks cannot cross accounts' });
  } else {
    item('android.bindingStatus.revokedClears', 'android', 'revoked → native runs the clearNotificationState() cleanup before resolving', NF, { file: pf, contract: '§7 table' });
    item('android.bindingStatus.staleGuard', 'android', "A late 'revoked' for a replaced credential cannot clear the new binding", NF, { file: pf, contract: '§8' });
  }
  // path pinning accepts the binding path
  const pin = find(t, /\/rora\/main\/push\/display\/binding/);
  const sc = body(t, 'setNotificationCredential', 'java');
  const scBp = inBody(sc, /bindingPath|BINDING_PATH/);
  const scBpCheck = inBody(sc, /BINDING_PATH\.equals|equals\(\s*BINDING_PATH|bindingPath.*equals|\.equals\(.*bindingPath/);
  item('android.bindingPath.pinned', 'android', `Path pinning accepts exactly ${BINDING_PATH} and setNotificationCredential stores it`,
    !sc ? NF : pin.length && scBp.length ? (scBpCheck.length ? PASS : REVIEW) : FAIL, { file: pf, hits: [...pin, ...scBp], contract: '§7 Android r5 (path pinning)',
      note: !pin.length ? 'binding path constant absent' : !scBp.length ? 'setNotificationCredential ignores bindingPath' : scBpCheck.length ? 'confirm an r4 call without bindingPath is still accepted (binding check then answers unknown)' : 'bindingPath stored but not compared to the pinned constant' });
  // tag-change clear
  const load = inBody(sc, /NotificationCredentialStore\.load\s*\(|\.load\s*\(\s*getContext/);
  const tagCmp = inBody(sc, /attachmentTag/).filter((h) => /equals|!=|==/.test(h.raw));
  const clr = inBody(sc, /clearAll\s*\(|clearNotificationState\w*\s*\(|clearState\s*\(/);
  const save = inBody(sc, /NotificationCredentialStore\.save\s*\(/);
  const tagOk = load.length && tagCmp.length && clr.length && (!save.length || clr[0].line < save[0].line);
  item('android.setCredential.tagChangeClear', 'android', 'setNotificationCredential: a different stored attachmentTag runs the clearNotificationState() cleanup before storing',
    !sc ? NF : tagOk ? PASS : FAIL, { file: pf, hits: [...load, ...tagCmp, ...clr, ...save], contract: '§7 table (r5 tag change)', note: tagOk ? null : 'stores over a different binding without clearing its notifications/identity cache' });
  // settle re-check, deliver drops foreign tag
  const cn = all.find(({ t }) => /static\s+void\s+deliver\s*\(/.test(t || ''));
  const settle = cn ? body(cn.t, 'settle', 'java') : null;
  const rechk = inBody(settle, /NotificationCredentialStore\.load|attachmentTag/);
  item('android.enrich.recheck', 'android', 'Enrichment re-reads the stored tag after the network call (an answer for a replaced binding is not posted)', rechk.length >= 2 ? PASS : cn ? FAIL : NF,
    { file: cn?.p || null, hits: rechk, contract: '§8 (native ignores answers across a binding change)' });
  const dl = cn ? body(cn.t, 'deliver', 'java') : null;
  const foreign = inBody(dl, /attachmentTag/);
  item('android.v2.dropsForeign', 'android', 'v2 push: no credential or a foreign `a` → nothing posted', foreign.length ? PASS : NF, { file: cn?.p || null, hits: foreign, contract: '§7 Android, §8' });
  // one MESSAGING_EVENT owner
  const mt = manifest ? show(manifest) : null;
  const owners = (mt || '').split('<service').filter((s) => /com\.google\.firebase\.MESSAGING_EVENT/.test(s) && !/tools:node="remove"/.test(s));
  const removed = find(mt, /pushnotifications\.MessagingService/);
  item('android.messaging.singleOwner', 'android', 'Exactly one FirebaseMessagingService owns MESSAGING_EVENT (Capacitor service removed)',
    !mt ? NF : owners.length === 1 && removed.length ? PASS : FAIL, { file: manifest, hits: [...removed, ...find(mt, /MESSAGING_EVENT/)], evidence: [`owners: ${owners.length}`, ...ev([...removed, ...find(mt, /MESSAGING_EVENT/)])], contract: '§7 Android' });
}

// ══════════════════════════════════════════════════════════════════════════
// iOS NATIVE
// ══════════════════════════════════════════════════════════════════════════
{
  const pluginTexts = iosPluginFiles.map((p) => ({ p, t: show(p) }));
  const methodHit = pluginTexts.flatMap(({ p, t }) => bodies(t, 'notificationBindingStatus', 'swift').map((b) => ({ ...b, file: p })))[0] || null;
  const registered = pluginTexts.flatMap(({ p, t }) => find(t, /CAPPluginMethod\s*\(\s*name:\s*"notificationBindingStatus"/).map((h) => ({ ...h, file: p })));
  item('ios.bindingStatus.method', 'ios', 'App plugin implements notificationBindingStatus() AND lists it in pluginMethods',
    !iosPluginClass ? NF : methodHit && registered.length ? PASS : methodHit || registered.length ? FAIL : NF,
    { file: methodHit?.file || iosPluginClass, evidence: [methodHit ? `${base(methodHit.file)} L${methodHit.start}: func notificationBindingStatus` : 'func absent', registered.length ? `${base(registered[0].file)} L${registered[0].line}: ${registered[0].text}` : 'not in pluginMethods (JS would get UNIMPLEMENTED → compat clear)'],
      contract: '§7 table, iOS r5', note: methodHit && !registered.length ? 'implemented but not registered' : null });
  const helperNames = methodHit ? [...new Set([...methodHit.text.slice(methodHit.text.indexOf('{')).matchAll(/(?:\b(?:Self|self|[A-Z]\w+)\.)?\b([a-z]\w+)\s*\(/g)].map((x) => x[1]).filter((n) => !COMMON_CALLS.has(n)))] : [];
  const related = methodHit ? [methodHit, ...IOS.flatMap((p) => helperNames.flatMap((n) => bodies(show(p), n, 'swift')))] : [];
  const relText = related.map((b) => b.text).join('\n');
  const statuses = ['active', 'expired', 'revoked', 'none', 'unknown'].filter((s) => new RegExp(`"${s}"|\\.${s}\\b`).test(relText));
  item('ios.bindingStatus.mapping', 'ios', 'Binding status mapping (active/expired/revoked/none/unknown) with the stored credential, Bearer, 4 s',
    !methodHit ? NF : statuses.length === 5 && /Bearer|Authorization/.test(relText) && /bindingPath/.test(relText) ? (/\b4(\.0)?\b|detailsTimeout|bindingTimeout/.test(relText) ? PASS : REVIEW) : FAIL,
    { file: methodHit?.file || null, evidence: [`status literals: ${statuses.join(', ') || 'none'}`, `bindingPath used: ${/bindingPath/.test(relText)}`, `bearer: ${/Bearer|Authorization/.test(relText)}`], contract: '§4, §7 table' });
  if (methodHit) {
    const L = linesOf(relText);
    const iRev = L.findIndex((l) => /credential_revoked|"revoked"|\.revoked\b/.test(l));
    const iClear = L.findIndex((l, i) => i >= Math.max(0, iRev - 2) && /RoraNotificationStore\.delete|removeAllDeliveredNotifications|clearNotificationStateNatively|clearAllState|clearState\s*\(/.test(l));
    const iResolveRev = L.findIndex((l) => /call\.resolve/.test(l) && /revoked/.test(l));
    const iResolve = iResolveRev >= 0 ? iResolveRev : L.findIndex((l, i) => i > iRev && /call\.resolve/.test(l));
    const ok = iRev >= 0 && iClear >= 0 && (iResolve < 0 || iClear < iResolve);
    const guardI = L.slice(Math.max(0, iRev), iClear >= 0 ? iClear + 1 : iRev + 8).find((l) => /clearIf\s*\(|load\(\)\??\.(credential|attachmentTag)\s*[!=]=|current\.(credential|attachmentTag)\s*[!=]=/.test(l));
    item('ios.bindingStatus.staleGuard', 'ios', "A late 'revoked' for a replaced credential cannot clear the new binding (stored credential re-read before clearing)",
      guardI ? PASS : FAIL, { file: methodHit.file, evidence: [guardI ? `guard: ${snip(guardI)}` : 'no re-read of the stored credential between the revoked answer and the clear'], contract: '§8 (late answers), lead check: late callbacks cannot cross accounts' });
    const full = ['RoraNotificationStore.delete', 'removeAllDeliveredNotifications', 'INInteraction.deleteAll'].filter((s) => relText.includes(s));
    item('ios.bindingStatus.revokedClears', 'ios', 'revoked → keychain item deleted, delivered notifications removed, badge 0, INInteraction.deleteAll, before resolving',
      ok ? (full.length === 3 ? REVIEW : FAIL) : FAIL, { file: methodHit.file, evidence: [iRev >= 0 ? `revoked: ${snip(L[iRev])}` : 'no revoked branch', iClear >= 0 ? `clear: ${snip(L[iClear])}` : 'no clear', `cleanup parts: ${full.join(', ') || 'none'}`],
        contract: '§7 table', note: ok ? 'order looks right; confirm completion handlers finish before call.resolve' : 'no native clear on revoked before resolving' });
  } else {
    item('ios.bindingStatus.revokedClears', 'ios', 'revoked → native clear before resolving', NF, { file: iosPluginClass, contract: '§7 table' });
    item('ios.bindingStatus.staleGuard', 'ios', "A late 'revoked' for a replaced credential cannot clear the new binding", NF, { file: iosPluginClass, contract: '§8' });
  }
  // bindingPath validated + pinned
  const st = iosStoreFile ? show(iosStoreFile) : null;
  const val = body(st, 'validated', 'swift');
  const vbp = inBody(val, /bindingPath/);
  const pinned = IOS.flatMap((p) => find(show(p), /\/rora\/main\/push\/display\/binding/).map((h) => ({ ...h, file: p })));
  const pinCmp = vbp.filter((h) => /==|!=|hasSuffix|isPinned|pinned/i.test(h.raw));
  item('ios.bindingPath.validatedPinned', 'ios', `bindingPath is validated and pinned to ${BINDING_PATH} before it is stored`,
    !val ? NF : vbp.length ? (pinned.length && pinCmp.length ? PASS : REVIEW) : FAIL,
    { file: iosStoreFile, hits: vbp, evidence: [...ev(vbp), ...pinned.slice(0, 2).map((h) => `${base(h.file)} L${h.line}: ${h.text}`)], contract: '§3, lead check (validated, pinned)',
      note: !vbp.length ? 'validated() has no bindingPath' : pinned.length && pinCmp.length ? null : 'route-shaped check only, not pinned to the binding path' });
  // setNotificationCredential: forwards bindingPath, tag-change clear
  const sc = pluginTexts.flatMap(({ p, t }) => bodies(t, 'setNotificationCredential', 'swift').map((b) => ({ ...b, file: p })))[0] || null;
  const scBp = inBody(sc, /bindingPath/);
  item('ios.setCredential.bindingPath', 'ios', 'setNotificationCredential stores bindingPath from the call', !sc ? NF : scBp.length ? PASS : FAIL, { file: sc?.file || null, hits: scBp, contract: '§7 table' });
  const load = inBody(sc, /RoraNotificationStore\.load\s*\(/);
  const tagCmp = inBody(sc, /attachmentTag/).filter((h) => /==|!=/.test(h.raw));
  const clr = inBody(sc, /removeAllDeliveredNotifications|clearNotificationState\w*\s*\(|clearAllState|clearState\s*\(|INInteraction\.deleteAll|applyBadge\(\s*0/);
  const save = inBody(sc, /RoraNotificationStore\.save\s*\(/);
  const ok = load.length && tagCmp.length && clr.length && (!save.length || clr[0].line < save[save.length - 1].line);
  item('ios.setCredential.tagChangeClear', 'ios', 'setNotificationCredential: a different stored attachmentTag runs the clearNotificationState() cleanup first',
    !sc ? NF : ok ? PASS : FAIL, { file: sc?.file || null, hits: [...load, ...tagCmp, ...clr, ...save], contract: '§7 table (r5 tag change)' });
  // NSE minimal fallback
  const nse = nseFiles.map((p) => ({ p, t: show(p) }));
  const nseText = nse.map((x) => x.t).join('\n');
  const minimalFns = nse.flatMap(({ p, t }) => bodies(t, /[A-Za-z_]\w*/, 'swift').filter((b) => /You have new messages/.test(b.text) || (/\.badge\s*=\s*nil/.test(b.text) && /\.sound\s*=\s*nil/.test(b.text))).map((b) => ({ ...b, file: p })));
  minimalFns.sort((a, b) => (a.end - a.start) - (b.end - b.start));
  const mf = minimalFns[0] || null;
  const parts = mf ? {
    body: /You have new messages/.test(mf.text) || /minimalBody|genericBody/.test(mf.text),
    badgeNil: /\.badge\s*=\s*nil/.test(mf.text), soundNil: /\.sound\s*=\s*nil/.test(mf.text),
    noAttachment: /\.attachments\s*=\s*\[\s*\]/.test(mf.text),
    category: /categoryIdentifier\s*=\s*(RoraNotificationCategory\.conversation\b|"rora\.conversation"|Self\.category\b|fallbackCategory|category\b)/.test(mf.text) && !/categoryIdentifier\s*=\s*.*\.n\\?\(/.test(mf.text),
  } : null;
  const okParts = parts && Object.values(parts).every(Boolean);
  item('ios.nse.minimalFallback', 'ios', "Minimal fallback: body 'You have new messages' (no number), badge = nil, sound = nil, no attachment, category rora.conversation",
    !nseFile ? NF : okParts ? PASS : FAIL, { file: mf?.file || nseFile, evidence: mf ? [`${base(mf.file)} L${mf.start}-${mf.end}`, ...Object.entries(parts).map(([k, v]) => `${k}: ${v ? 'yes' : 'NO'}`)] : ['no function builds the minimal fallback (old generic keeps the payload count, badge and sound)'],
      contract: '§7 iOS r5, §8' });
  const nameRefs = mf ? nse.flatMap(({ p, t }) => find(t, new RegExp(`\\b${(mf.text.match(/func\s+(\w+)/) || [])[1] || 'minimal'}\\s*\\(`)).map((h) => ({ ...h, file: p }))) : [];
  const caseWords = { noCredential: /credential\s*==\s*nil|guard\s+let\s+credential|no(Usable)?Credential|\.none\b/i, foreignTag: /attachmentTag\s*[!=]=|foreign|anotherAccount|otherAccount/i, revoked: /credential_revoked|revoked/i, notFound: /\b404\b|unavailable/ };
  const caseHits = Object.fromEntries(Object.entries(caseWords).map(([k, re]) => [k, nse.flatMap(({ p, t }) => find(t, re).map((h) => ({ ...h, file: p })))]));
  item('ios.nse.minimalCases', 'ios', 'Minimal fallback used for: no credential, foreign tag, credential_revoked, 404', !okParts ? (nseFile ? FAIL : NF) : REVIEW,
    { file: mf?.file || nseFile, evidence: [`call sites of the fallback builder: ${nameRefs.length}`, ...nameRefs.slice(0, 6).map((h) => `${base(h.file)} L${h.line}: ${h.text}`), ...Object.entries(caseHits).map(([k, h]) => `${k}: ${h.length ? `${base(h[0].file)} L${h[0].line}` : 'no marker'}`)],
      contract: '§7 iOS r5', note: okParts ? 'mapping of each case to the fallback needs a human read of the routes listed' : 'no minimal fallback to route to' });
  // post-fetch re-check
  const svc = nseFile ? show(nseFile) : null;
  const fetchFn = bodies(svc, /[A-Za-z_]\w*/, 'swift').filter((b) => /await\s+(Self\.)?get\(|session\.data\(for/.test(b.text) && /detailsPath|details/.test(b.text)).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0] || null;
  let recheck = [];
  if (fetchFn) {
    const fl = linesOf(fetchFn.text);
    const iGet = fl.findIndex((l) => /await\s+(Self\.)?get\(|session\.data\(for/.test(l));
    recheck = fl.map((l, i) => ({ line: fetchFn.start + i, text: snip(l), raw: l, i })).filter((h) => h.i > iGet && /RoraNotificationStore\.load\s*\(|stillCurrent|isCurrent|reread|reRead|recheck|reCheck/.test(h.raw));
  }
  const anyLaterLoad = find(svc, /RoraNotificationStore\.load\s*\(/);
  item('ios.nse.postFetchRecheck', 'ios', 'After the details fetch (before completion), re-read the stored tag + credential; changed → minimal fallback',
    !nseFile ? NF : recheck.length ? PASS : anyLaterLoad.length > 1 ? REVIEW : FAIL,
    { file: nseFile, hits: recheck.length ? recheck : anyLaterLoad, contract: '§7 iOS r5', note: recheck.length ? null : `RoraNotificationStore.load() calls in the extension: ${anyLaterLoad.length} (the route decision only)` });
  // categories vs server
  const serverText = show('backend-logic/pushArch/pushContract.js', SERVER_REF);
  const serverN = serverText && /\.n9plus/.test(serverText) && /\.n\$\{/.test(serverText);
  const serverEv = find(serverText, /CONVERSATION_FALLBACK_CATEGORY\s*=|n9plus|\.n\$\{/);
  const swiftLits = IOS.flatMap((p) => linesOf(show(p)).flatMap((l, i) => [...l.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => ({ file: p, line: i + 1, lit: m[1], text: snip(l) }))));
  const isPrefix = (s) => s.replace(/^\\\((?:[\w.]*conversation|[\w.]*[Cc]ategory\w*|[\w.]*prefix\w*|Self\.\w+)\)/, 'rora.conversation');
  const norm = swiftLits.map((x) => ({ ...x, n: isPrefix(x.lit) }));
  const countLits = norm.filter((x) => /^(rora\.conversation)?\.(n?\d|n?\\\(|n?9plus)/.test(x.n) && (x.n.startsWith('rora.conversation') || x.n.startsWith('.')));
  const nScheme = countLits.filter((x) => /^(rora\.conversation)?\.n(\d|\\\(|9plus)/.test(x.n));
  const bare = countLits.filter((x) => /^(rora\.conversation)?\.(\d|\\\(|9plus)/.test(x.n));
  const regs = categoryFiles.flatMap((p) => find(show(p), /UNNotificationCategory\s*\(|setNotificationCategories/).map((h) => ({ ...h, file: p })));
  const fallbackLit = norm.filter((x) => x.n === 'rora.conversation');
  const nseSets = nse.flatMap(({ p, t }) => find(t, /categoryIdentifier\s*=/).map((h) => ({ ...h, file: p })));
  const evid = [
    `server (${SERVER_REF} pushContract.js): ${serverN ? 'rora.conversation.n1…n9, rora.conversation.n9plus' : 'scheme not found'}${serverEv[0] ? ` (L${serverEv.map((h) => h.line).join(',')})` : ''}`,
    `registration calls: ${regs.map((h) => `${base(h.file)} L${h.line}`).join(', ') || 'none'}`,
    ...bare.slice(0, 4).map((x) => `BARE ${base(x.file)} L${x.line}: ${x.text}`),
    ...nScheme.slice(0, 4).map((x) => `n-scheme ${base(x.file)} L${x.line}: ${x.text}`),
    `fallback 'rora.conversation': ${fallbackLit.length ? `${base(fallbackLit[0].file)} L${fallbackLit[0].line}` : 'absent'}`,
    ...nseSets.slice(0, 4).map((h) => `NSE sets ${base(h.file)} L${h.line}: ${h.text}`),
  ];
  let catStatus, catNote;
  if (!IOS.length || !regs.length) { catStatus = NF; catNote = 'no category registration'; }
  else if (bare.length) { catStatus = FAIL; catNote = 'MISMATCH: iOS uses rora.conversation.<N>/9plus while the server emits rora.conversation.n<N>/n9plus: the payload category is unregistered, so hidden previews fall back to the system placeholder and the NSE count re-set does not match'; }
  else if (nScheme.length && nScheme.some((x) => /n9plus/.test(x.n)) && fallbackLit.length) { catStatus = nScheme.some((x) => /\\\(/.test(x.n)) ? REVIEW : PASS; catNote = catStatus === REVIEW ? 'ids are built programmatically; confirm the range is exactly 1…9' : null; }
  else if (fallbackLit.length && !countLits.length) { catStatus = NF; catNote = "only the fallback 'rora.conversation' is registered; the count categories are recommended, not required (§2)"; }
  else { catStatus = REVIEW; catNote = 'count categories partly present'; }
  item('ios.categories.match', 'ios', 'Registered categories are exactly rora.conversation.n1 … n9, rora.conversation.n9plus (+ rora.conversation), matching the server', catStatus,
    { file: categoryFiles[0] || null, evidence: evid, contract: '§7 iOS hidden previews, Appendix A', note: catNote });
  const revokedDel = find(nseText, /RoraNotificationStore\.delete\s*\(/);
  item('ios.nse.revokedDeletes', 'ios', 'NSE deletes the stored credential on credential_revoked', revokedDel.length ? PASS : nseFile ? FAIL : NF, { file: nseFile, hits: find(svc, /RoraNotificationStore\.delete\s*\(/), contract: '§4 table' });
}

// ══════════════════════════════════════════════════════════════════════════
// Readiness record (published with the branch, if any)
// ══════════════════════════════════════════════════════════════════════════
{
  const docs = ALL.filter((p) => /^docs\//.test(p) && /r5[-_ ]?ready|r5[-_]readiness|readiness[-_]record|R5-READY|build-provenance\.json$/i.test(p));
  const prov = docs.filter((p) => p.endsWith('.json')).map((p) => { try { const j = JSON.parse(show(p)); return { p, head: j.head || j.installedHead || j.source || null, built: j.builtAtUtc || null, installed: j.installedMatchesBuilt ?? null }; } catch { return null; } }).filter(Boolean);
  let content = [];
  try { content = git(['grep', '-l', '-I', '-E', '8B-R3-(ANDROID|IOS)-R5-READY', SHA, '--', 'docs']).split('\n').filter(Boolean).map((l) => l.replace(`${SHA}:`, '')); } catch { content = []; }
  const found = [...new Set([...docs, ...content])];
  item('record.readiness', 'cross', 'Installed-build readiness record published with the branch (8B-R3-ANDROID-R5-READY / 8B-R3-IOS-R5-READY)', found.length ? REVIEW : NF,
    { evidence: found.length ? [...found.slice(0, 6), ...prov.map((x) => `${base(x.p)}: installed head ${x.head || '?'}${x.head ? ` (${(() => { try { git(['merge-base', '--is-ancestor', x.head, SHA]); return 'in this ref'; } catch { return 'NOT in this ref'; } })()})` : ''}, built ${x.built || '?'}, installed matches built: ${x.installed}`)] : ['none in this ref'],
      note: found.length ? 'compare the installed SHA it names with this ref (an r5 record must name an r5 build)' : null });
}

// ══════════════════════════════════════════════════════════════════════════
// BEHAVIOURAL PROBES
// ══════════════════════════════════════════════════════════════════════════
/** The `reason:` expression inside a call's argument text, or null. */
function reasonExpr(args) {
  const i = args.search(/\breason\s*:/);
  if (i < 0) return null;
  const j = args.indexOf(':', i) + 1;
  let depth = 0, k = j;
  for (; k < args.length; k++) {
    const c = args[k];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) break; depth--; }
    else if (c === ',' && depth === 0) break;
  }
  return args.slice(j, k).trim() || null;
}
/**
 * What this branch's Auth.jsx hands the boundary for each event class: the explicit
 * reason expression at each call site, setAuthedUser's own default, and the pure
 * top-level helpers they call (e.g. a status → reason mapper). Evaluated in the probe.
 */
function authEvents() {
  const t = T.auth;
  if (!t) return null;
  const fns = {};
  for (const m of t.matchAll(/^(?:export\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) {
    const b = body(t, m[1], 'js');
    if (b && b.end - b.start < 60) fns[m[1]] = b.text.replace(/^[A-Za-z_$][\w$]*/, `function ${m[1]}`);
  }
  const sau = body(t, 'setAuthedUser', 'js');
  const sauReset = sau ? calls(sau.text, 'nativeSessionBoundary.reset')[0] : null;
  const defaultExpr = sauReset ? reasonExpr(sauReset.args) : null;
  const explicitNull = (b, pick) => {
    const cs = b ? calls(b.text, 'setAuthedUser').filter((c) => /^null\b/.test(c.args)) : [];
    const c = pick ? cs.find(pick) : cs[0];
    return c ? { expr: reasonExpr(c.args), via: 'setAuthedUser', line: b.start + c.line - 1, text: c.text } : null;
  };
  const toIdx = t.search(/onSessionTimeout\s*=/);
  const toEnd = toIdx >= 0 ? blockEnd(t, toIdx) : -1;
  const timeout = toIdx >= 0 && toEnd > 0 ? { start: lineAt(t, toIdx), text: t.slice(toIdx, toEnd + 1) } : null;
  const ru = body(t, 'refreshUser', 'js');
  const lo = body(t, 'logout', 'js');
  const loReset = lo ? calls(lo.text, 'nativeSessionBoundary.reset')[0] : null;
  const ruReset = ru ? calls(ru.text, 'nativeSessionBoundary.reset').find((c) => /account\s*\(\s*\)/.test(c.args)) : null;
  const events = {
    e440: explicitNull(timeout),
    e401: explicitNull(ru, (c) => /shouldInvalidateAuthedSession/.test(linesOf(ru.text).slice(Math.max(0, c.line - 3), c.line).join(' '))),
    logout: loReset ? { expr: reasonExpr(loReset.args), via: 'reset', line: lo.start + loReset.line - 1, text: loReset.text } : explicitNull(lo),
    restricted: ruReset ? { expr: reasonExpr(ruReset.args), via: 'reset', line: ru.start + ruReset.line - 1, text: ruReset.text } : null,
  };
  return { fns, defaultExpr, defaultLine: sau && sauReset ? sau.start + sauReset.line - 1 : null, events };
}
const probes = { ran: false, dir: null, error: null };
if (EXEC && F.boundary) {
  try { runProbes(); } catch (error) { probes.error = String(error?.message || error).slice(0, 300); item('probe.harness', 'shared', 'Behavioural probes', REVIEW, { note: `probe harness failed: ${probes.error}` }); }
}

function runProbes() {
  _probeSources();
  const dir = fs.mkdtempSync(path.join(path.dirname(new URL(import.meta.url).pathname), `.probe-${SHA.slice(0, 8)}-`));
  probes.dir = dir;
  const REAL = new Set(['sessionBoundary.js', 'pushReconciler.js', 'pushTap.js', 'notificationBridge.js', 'conversationKey.js', 'badgeSync.js', 'badgeRefresh.js']);
  for (const p of badgeCallers) if (p.endsWith('.js')) REAL.add(base(p));
  const state = { n: 0, done: new Map(), stubs: 0 };
  const exists = new Set(ALL);
  function rewrite(code, srcPath) {
    const replaceSpec = (spec, clause) => {
      if (spec.startsWith('.')) {
        let resolved = path.posix.normalize(path.posix.join(path.posix.dirname(srcPath), spec));
        if (!exists.has(resolved) && exists.has(resolved + '.js')) resolved += '.js';
        if (REAL.has(base(resolved)) && exists.has(resolved) && !isTest(resolved)) return './' + materialize(resolved);
      }
      return './' + stub(spec, clause, code);
    };
    code = code.replace(/(^|\n)(\s*(?:import|export)\s+)([^'";]*?)(\s*from\s*)(['"])([^'"]+)\5/g, (all, nl, kw, clause, from, q, spec) => `${nl}${kw}${clause}${from}${q}${replaceSpec(spec, `${kw}${clause}`)}${q}`);
    code = code.replace(/(^|\n)(\s*import\s*)(['"])([^'"]+)\3/g, (all, nl, kw, q, spec) => `${nl}${kw}${q}${replaceSpec(spec, 'import')}${q}`);
    code = code.replace(/\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g, (all, q, spec) => `import(${q}${replaceSpec(spec, 'dynamic')}${q})`);
    code = code.replace(/import\.meta\.env\b/g, '(globalThis.__r5.env)');
    return code;
  }
  function materialize(srcPath) {
    if (state.done.has(srcPath)) return state.done.get(srcPath);
    const local = `m${state.n++}_${base(srcPath).replace(/\.(m?js|jsx)$/, '')}.mjs`;
    state.done.set(srcPath, local);
    fs.writeFileSync(path.join(dir, local), rewrite(show(srcPath), srcPath));
    return local;
  }
  function stub(spec, clause, code) {
    const names = new Set();
    let hasDefault = false;
    const c = clause.replace(/^\s*(import|export)\s+/, '');
    const named = c.match(/\{([^}]*)\}/);
    if (named) for (const part of named[1].split(',')) { const n = part.trim().split(/\s+as\s+/)[0].trim(); if (n === 'default') hasDefault = true; else if (/^[A-Za-z_$][\w$]*$/.test(n)) names.add(n); }
    const ns = c.match(/\*\s+as\s+([A-Za-z_$][\w$]*)/);
    if (ns) for (const m of code.matchAll(new RegExp(`\\b${ns[1]}\\.([A-Za-z_$][\\w$]*)`, 'g'))) names.add(m[1]);
    const def = c.replace(/\{[^}]*\}/, '').replace(/\*\s+as\s+\w+/, '').replace(/,/g, ' ').trim();
    if (/^import/.test(clause.trim()) && def && /^[A-Za-z_$][\w$]*$/.test(def)) hasDefault = true;
    if (clause === 'dynamic') hasDefault = true;
    const file = `s${state.stubs++}.mjs`;
    const lines = [`const M = globalThis.__r5.module(${JSON.stringify(spec)});`, 'export default M.default;'];
    for (const n of names) lines.push(`export const ${n} = M[${JSON.stringify(n)}];`);
    fs.writeFileSync(path.join(dir, file), lines.join('\n') + '\n');
    return file;
  }
  const entries = {
    boundary: materialize(F.boundary),
    reconciler: F.reconciler ? materialize(F.reconciler) : null,
    bridge: F.bridge ? materialize(F.bridge) : null,
    badge: badgeCallers.filter((p) => p.endsWith('.js') && p !== F.bridge).map((p) => materialize(p)),
  };
  fs.writeFileSync(path.join(dir, 'registry.mjs'), REGISTRY);
  fs.writeFileSync(path.join(dir, 'runner.mjs'), RUNNER);
  const auth = authEvents();
  if (auth) fs.writeFileSync(path.join(dir, 'auth-events.mjs'), 'export default ' + JSON.stringify(auth) + ';\n');
  const scenarios = [
    'boundary.reason',
    ...(entries.reconciler ? ['session_start', 'session_ended', 'logout', 'account_change', 'restricted', 'none'].map((r) => `reconciler.${r}`) : []),
    ...(entries.reconciler && auth ? ['e401', 'e440', 'coldStart', 'logout', 'accountChange', 'restricted'].map((e) => `events.${e}`) : []),
    ...(entries.bridge ? ['missing', 'revoked', 'active', 'expired', 'none', 'unknown', 'reject'].map((s) => `binding.${s}`) : []),
    ...(entries.bridge ? ['store.bindingPath'] : []),
    ...(entries.bridge || entries.badge.length ? ['badge.android', 'badge.ios.match', 'badge.ios.mismatch', 'badge.ios.lateLogout', 'badge.ios.sameAccountRelogin'] : []),
  ];
  const out = {};
  for (const s of scenarios) {
    const args = ['--permission', `--allow-fs-read=${dir}`, path.join(dir, 'runner.mjs'), s, JSON.stringify(entries)];
    let r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 20000 });
    if (r.status !== 0 && /permission|ERR_ACCESS_DENIED|bad option/i.test(r.stderr || '')) r = spawnSync(process.execPath, args.slice(2), { cwd: dir, encoding: 'utf8', timeout: 20000 });
    const last = (r.stdout || '').trim().split('\n').filter(Boolean).pop();
    try { out[s] = JSON.parse(last); } catch { out[s] = { error: (r.stderr || r.error?.message || 'no output').trim().split('\n').slice(-3).join(' | ').slice(0, 300) }; }
  }
  probes.ran = true;
  probes.entries = entries;
  probes.raw = out;
  // ── interpret ──
  const b = out['boundary.reason'];
  item('probe.boundary.reason', 'shared', 'PROBE: reset(next, { reason }) delivers reason to observers', b?.error ? REVIEW : b?.reason === 'session_start' ? PASS : FAIL,
    { file: F.boundary, evidence: [JSON.stringify(b).slice(0, 200)], contract: '§7 rule 0' });
  if (entries.reconciler) {
    const expect = { session_start: [0, 0], session_ended: [0, 1], logout: [1, 0], account_change: [1, 0], restricted: [1, 0] };
    const rows = Object.entries(expect).map(([r, [cl, ck]]) => { const o = out[`reconciler.${r}`]; const ok = o && !o.error && o.clear === cl && o.checkBinding === ck; return { r, o, ok }; });
    const errored = rows.filter((x) => x.o?.error);
    item('probe.reconciler.mapping', 'shared', 'PROBE: reconciler reset: session_ended → checkBinding only; session_start → nothing; logout/account_change/restricted → clear only',
      errored.length ? REVIEW : rows.every((x) => x.ok) ? PASS : FAIL,
      { file: F.reconciler, contract: '§7 rule 0', evidence: [...rows.map((x) => `${x.r}: ${x.o?.error ? `error ${x.o.error}` : `clear=${x.o.clear} checkBinding=${x.o.checkBinding}`} (want clear=${expect[x.r][0]} checkBinding=${expect[x.r][1]}) ${x.ok ? 'ok' : 'WRONG'}`),
        `no reason (legacy call): ${out['reconciler.none']?.error ? 'error' : `clear=${out['reconciler.none']?.clear} checkBinding=${out['reconciler.none']?.checkBinding}`} (INFO: an unknown reason should over-clear)`] });
  }
  if (entries.reconciler && auth) {
    const want = { e401: [0, 1], e440: [0, 1], coldStart: [0, null], logout: [1, null], accountChange: [1, null], restricted: [1, null] };
    const label = { e401: 'web-session 401 (refreshUser)', e440: 'web-session 440 (onSessionTimeout)', coldStart: 'cold start / sign-in of the enrolled account', logout: 'explicit logout', accountChange: 'account replacement 28 → 30', restricted: 'confirmed restriction' };
    const rows = Object.entries(want).map(([e, [cl, ck]]) => {
      const o = out[`events.${e}`];
      const ok = o && !o.error && o.clear === cl && (ck == null || o.checkBinding === ck);
      return { e, o, ok, keepOk: o && !o.error && (cl === 0 ? o.clear === 0 : o.clear >= 1) };
    });
    const ev401 = rows.find((r) => r.e === 'e401');
    item('probe.events.semantics', 'shared', "PROBE (branch's own reasons): 401/440 keep enrollment and check the binding; cold start keeps; logout/account change/restriction clear",
      rows.some((r) => r.o?.error) ? REVIEW : rows.every((r) => r.ok) ? PASS : FAIL,
      { file: F.reconciler, contract: '§8 rule, §7 rule 0',
        evidence: rows.map((r) => `${label[r.e]}: reason=${JSON.stringify(r.o?.reason)} → ${r.o?.error ? `error ${r.o.error}` : `clear=${r.o.clear} checkBinding=${r.o.checkBinding}`}${r.o?.enrolled && r.o.enrolled !== 'active' ? ` (enrolment drive: ${r.o.enrolled})` : ''} (want clear=${want[r.e][0]}${want[r.e][1] != null ? ` checkBinding=${want[r.e][1]}` : ''}) ${r.ok ? 'ok' : 'WRONG'}`),
        note: ev401 && ev401.o && !ev401.o.error && ev401.o.clear > 0 ? `a generic 401 clears notification state (reason ${JSON.stringify(ev401.o.reason)})` : null });
    item('probe.events.401keeps', 'android', 'PROBE: a generic web-session 401 does not clear notification state', ev401?.o?.error ? REVIEW : ev401?.o?.clear === 0 ? PASS : FAIL,
      { file: F.auth, hits: auth.events.e401 ? [{ line: auth.events.e401.line, text: auth.events.e401.text }] : [], contract: '§8 (a web-session 401/440 is not a notification boundary)',
        evidence: [`401 call site: ${auth.events.e401 ? `L${auth.events.e401.line}: ${auth.events.e401.text}` : 'not found'}`, `reason produced: ${JSON.stringify(ev401?.o?.reason)} → clear=${ev401?.o?.clear} checkBinding=${ev401?.o?.checkBinding}`,
          `setAuthedUser default: ${auth.defaultExpr ? `L${auth.defaultLine}: ${snip(auth.defaultExpr).slice(0, 120)}` : 'none (no reason)'}`] });
  }
  if (entries.bridge) {
    const want = { missing: 1, revoked: 1, active: 0, expired: 0, none: 0, unknown: 0 };
    const rows = Object.entries(want).map(([s, w]) => { const o = out[`binding.${s}`]; return { s, o, ok: o && !o.error && o.noExport !== true && (o.cleared > 0 ? 1 : 0) === w }; });
    const noExport = rows.some((x) => x.o?.noExport);
    item('probe.bridge.checkBinding', 'shared', 'PROBE: checkNotificationBinding(): method missing (UNIMPLEMENTED) → clear; revoked → clear; active/expired/none/unknown → keep',
      noExport ? NF : rows.some((x) => x.o?.error) ? REVIEW : rows.every((x) => x.ok) ? PASS : FAIL,
      { file: F.bridge, contract: '§7 rule 0 + compatibility rule', evidence: [...rows.map((x) => `${x.s}: ${x.o?.noExport ? 'no export' : x.o?.error ? `error ${x.o.error}` : `cleared=${x.o.cleared} returned=${JSON.stringify(x.o.returned)}`} (want ${want[x.s] ? 'clear' : 'keep'}) ${x.ok ? 'ok' : 'WRONG'}`),
        `implemented but rejected (NETWORK): ${out['binding.reject']?.noExport ? 'no export' : `cleared=${out['binding.reject']?.cleared}`} (INFO)`] });
    const s = out['store.bindingPath'];
    item('probe.bridge.storeBindingPath', 'shared', 'PROBE: storeNotificationCredential passes bindingPath to native and never conversationSecret',
      s?.error ? REVIEW : s?.noExport ? NF : s?.args?.bindingPath === BINDING_PATH && !('conversationSecret' in (s.args || {})) ? PASS : FAIL,
      { file: F.bridge, contract: '§3, §7', evidence: [JSON.stringify(s?.args || s).slice(0, 220)] });
  }
  if (out['badge.android']) {
    const a = out['badge.android'], m = out['badge.ios.match'], mm = out['badge.ios.mismatch'], late = out['badge.ios.lateLogout'], same = out['badge.ios.sameAccountRelogin'];
    item('probe.badge.android', 'android', 'PROBE: on Android, no driver of the badge modules issues GET /push/badge', a?.error ? REVIEW : a.badgeGets === 0 ? PASS : FAIL,
      { file: badgeCallers[0] || F.bridge, contract: '§7 rule 9 (r5)', evidence: [`GET /push/badge: ${a?.badgeGets} (drivers: ${(a?.driven || []).join(', ').slice(0, 150)})`] });
    const reached = m && !m.error && m.badgeGets > 0;
    item('probe.badge.iosAccount', 'ios', 'PROBE: iOS applies a badge answer for the account on screen and discards one for another account',
      !reached ? REVIEW : mm?.setBadge?.some((x) => x?.count === 5) ? FAIL : m.setBadge?.some((x) => x?.count === 5) ? PASS : REVIEW,
      { file: badgeCallers[0] || F.bridge, contract: '§6, §7 rule 0', evidence: [`match (account 28 on 28): GET=${m?.badgeGets} setBadgeCount=${JSON.stringify(m?.setBadge)}`, `mismatch (answer for 30 on 28): GET=${mm?.badgeGets} setBadgeCount=${JSON.stringify(mm?.setBadge)}`],
        note: !reached ? 'the probe could not reach a /push/badge call through the exported functions' : null });
    item('probe.badge.iosLateLogout', 'ios', 'PROBE: a badge answer that lands after a logout is discarded (without accountRequests.js aborts)',
      late?.error || !reached ? REVIEW : late.setBadge?.some((x) => x?.count === 5) ? (results.find((x) => x.id === 'js.accountRequests.lateAnswers')?.status === PASS ? REVIEW : FAIL) : PASS,
      { file: badgeCallers[0] || F.bridge, contract: '§6, §8', evidence: [`after logout: setBadgeCount=${JSON.stringify(late?.setBadge)}`, `logout + same-account sign-in before the answer: setBadgeCount=${JSON.stringify(same?.setBadge)} (INFO: needs a generation check or accountRequests.js)`],
        note: late?.setBadge?.some((x) => x?.count === 5) ? 'module applies late answers; in the app only accountRequests.js aborts protect it' : null });
  }
}

// ─── verdicts ───────────────────────────────────────────────────────────────
// A probe result overrides the static item it measures when they disagree.
const override = { 'js.auth.sessionEndKeepsEnrollment': 'probe.events.semantics', 'js.boundary.reason': 'probe.boundary.reason', 'js.reconciler.resetMapping': 'probe.reconciler.mapping', 'js.bridge.checkBinding': 'probe.bridge.checkBinding',
  'js.bridge.compatFallback': 'probe.bridge.checkBinding', 'js.bridge.bindingPathForwarded': 'probe.bridge.storeBindingPath', 'js.badge.iosOnly': 'probe.badge.android', 'js.badge.accountCheck': 'probe.badge.iosAccount' };
for (const r of results) {
  const p = results.find((x) => x.id === override[r.id]);
  if (p && p.status === FAIL && r.status !== FAIL) { r.note = [r.note, `overridden by ${p.id}: FAIL`].filter(Boolean).join('; '); r.status = FAIL; }
  if (p && p.status === PASS && r.status === REVIEW) { r.note = [r.note, `confirmed by ${p.id}`].filter(Boolean).join('; '); r.status = PASS; }
  else if (p && p.status === PASS && (r.status === FAIL || r.status === NF)) { r.note = [r.note, `static pattern not matched (${r.status}); behaviour confirmed by ${p.id}`].filter(Boolean).join('; '); r.status = PASS; }
}
const REQUIRED = {
  shared: ['js.boundary.reason', 'js.auth.reasons', 'js.auth.logoutReason', 'js.auth.restrictedReason', 'js.auth.sessionEndKeepsEnrollment', 'js.reconciler.resetMapping',
    'js.bridge.checkBinding', 'js.bridge.compatFallback', 'js.bridge.bindingPathForwarded', 'js.controller.checkBindingWired', 'js.accountRequests.lateAnswers', 'js.badge.accountCheck', 'cross.badge.oneScheduler'],
  android: ['js.badge.iosOnly', 'android.bindingStatus.method', 'android.bindingStatus.mapping', 'android.bindingStatus.revokedClears', 'android.bindingStatus.staleGuard', 'android.bindingPath.pinned', 'android.setCredential.tagChangeClear', 'android.messaging.singleOwner'],
  ios: ['js.badge.ordering', 'ios.bindingStatus.method', 'ios.bindingStatus.mapping', 'ios.bindingStatus.revokedClears', 'ios.bindingStatus.staleGuard', 'ios.bindingPath.validatedPinned', 'ios.setCredential.tagChangeClear',
    'ios.nse.minimalFallback', 'ios.nse.postFetchRecheck', 'ios.categories.match'],
};
function verdict(platform) {
  const ids = [...REQUIRED.shared, ...REQUIRED[platform]];
  const rows = ids.map((id) => {
    const rs = results.filter((r) => r.id === id);
    const worst = rs.find((r) => r.status === FAIL) || rs.find((r) => r.status === NF) || rs.find((r) => r.status === REVIEW) || rs[0];
    return { id, status: worst ? worst.status : NF };
  });
  const count = (s) => rows.filter((r) => r.status === s).length;
  const blocking = rows.filter((r) => r.status === FAIL || (r.status === NF && r.id !== 'ios.categories.match'));
  return { ready: blocking.length === 0 && count(REVIEW) === 0, readyPendingReview: blocking.length === 0, pass: count(PASS), fail: count(FAIL), notFound: count(NF), review: count(REVIEW),
    blocking: blocking.map((r) => `${r.id} ${r.status}`), review_items: rows.filter((r) => r.status === REVIEW).map((r) => r.id) };
}
const report = {
  tool: 'verify-r5-readiness.mjs', contract: { revision: 'r5', commit: '41dc583d', sha256: '041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a' },
  ref: REF, commit: SHA, head: SUBJECT, serverRef: SERVER_REF, generatedAt: new Date().toISOString(), files,
  verdict: { android: verdict('android'), ios: verdict('ios') }, probes: { ran: probes.ran, error: probes.error, entries: probes.entries || null, raw: probes.raw || null },
  checks: results,
};
if (probes.dir && !flag('--keep-probe')) fs.rmSync(probes.dir, { recursive: true, force: true });
const json = JSON.stringify(report, null, 2);
if (OUT) fs.writeFileSync(OUT, json + '\n');
else process.stdout.write(json + '\n');
if (TEXT) {
  const w = OUT ? (s) => process.stdout.write(s + '\n') : (s) => process.stderr.write(s + '\n');
  w(`\n== ${REF} @ ${SUBJECT}`);
  for (const r of results) w(`${r.status.padEnd(9)} ${r.id.padEnd(40)} ${r.file ? `${r.file.replace(/^rora-frontend\//, '')}${r.lines.length ? ':' + r.lines.slice(0, 6).join(',') : ''}` : ''}${r.note ? `  -- ${r.note}` : ''}`);
  for (const p of ['android', 'ios']) { const v = report.verdict[p]; w(`VERDICT ${p}: ${v.ready ? 'READY' : v.readyPendingReview ? 'READY PENDING REVIEW' : 'NOT READY'}  pass=${v.pass} fail=${v.fail} notFound=${v.notFound} review=${v.review}${v.blocking.length ? `  blocking: ${v.blocking.join('; ')}` : ''}`); }
}

// ─── probe runtime (written into the temp dir) ─────────────────────────────
var REGISTRY, RUNNER;
function _probeSources() {
  REGISTRY = String.raw`
const S = { platform: 'android', deviceImpl: {}, calls: [], http: [], routes: {}, listeners: [], env: { DEV: false, PROD: true, MODE: 'production' } };
const generic = new Proxy(function () {}, {
  get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : generic),
  apply: () => Promise.resolve(undefined),
  construct: () => generic,
});
const device = new Proxy({}, {
  get: (t, k) => {
    if (k === 'then' || typeof k === 'symbol') return undefined;
    return (...args) => {
      S.calls.push([k, args[0]]);
      const impl = S.deviceImpl[k];
      if (impl) return impl(...args);
      return Promise.reject(Object.assign(new Error('"RoraDevice.' + k + '()" is not implemented on ' + S.platform), { code: 'UNIMPLEMENTED' }));
    };
  },
});
const http = {
  defaults: { baseURL: 'https://api.rorasocial.com', headers: { common: {} } },
  interceptors: { request: { use() { return 0; }, eject() {} }, response: { use() { return 0; }, eject() {} } },
  async get(url, config) { S.http.push(['GET', url]); const r = S.routes['GET ' + url.split('?')[0]]; if (r) return r(config); throw Object.assign(new Error('no route'), { response: { status: 404, data: {} } }); },
  async post(url, body, config) { S.http.push(['POST', url]); const r = S.routes['POST ' + url]; if (r) return r(body, config); return { data: {} }; },
  async request(c) { return this.get(c.url, c); },
};
const fakes = {
  '@capacitor/core': { Capacitor: { getPlatform: () => S.platform, isNativePlatform: () => true, isPluginAvailable: () => true, convertFileSrc: (x) => x }, registerPlugin: (n) => (n === 'RoraDevice' ? device : generic) },
  '@capacitor/app': { App: { addListener: (ev, cb) => { S.listeners.push([ev, cb]); return Promise.resolve({ remove: async () => {} }); }, getLaunchUrl: async () => null, getState: async () => ({ isActive: true }), minimizeApp: async () => {} } },
};
function module(spec) {
  if (fakes[spec]) return { default: generic, ...fakes[spec] };
  if (/(^|\/)axios(\.jsx?)?$/.test(spec)) return { default: http };
  if (/(^|\/)roraDevice(\.js)?$/.test(spec)) return { RoraDevice: device, default: device };
  if (/(^|\/)native(\.js)?$/.test(spec)) return new Proxy({ isNativeTrial: () => true, default: generic }, { get: (t, k) => (k in t ? t[k] : generic) });
  if (/(^|\/)nativeMedia(\.js)?$/.test(spec)) return new Proxy({ apiOrigin: () => 'https://api.rorasocial.com', default: generic }, { get: (t, k) => (k in t ? t[k] : generic) });
  return new Proxy({ default: generic }, { get: (t, k) => (k in t ? t[k] : generic) });
}
globalThis.__r5 = { S, module, env: S.env, device, http };
`;
  RUNNER = String.raw`
import './registry.mjs';
const { S } = globalThis.__r5;
const [scenario, entriesJson] = process.argv.slice(2);
const E = JSON.parse(entriesJson);
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms = 600) => Promise.race([Promise.resolve(p).catch((e) => ({ threw: String(e && e.message || e) })), tick(ms).then(() => ({ timeout: true }))]);
const done = (o) => { console.log(JSON.stringify(o)); process.exit(0); };
async function main() {
  const boundaryMod = await import('./' + E.boundary);
  if (scenario === 'boundary.reason') {
    const b = boundaryMod.createSessionBoundary(); let got = null;
    b.onReset((e) => { got = e; });
    b.reset('28', { reason: 'session_start' });
    return done({ reason: got && got.reason, keys: got ? Object.keys(got) : [] });
  }
  if (scenario.startsWith('reconciler.')) {
    const reason = scenario.slice('reconciler.'.length);
    const { createPushReconciler } = await import('./' + E.reconciler);
    const boundary = boundaryMod.createSessionBoundary();
    const c = { clear: 0, checkBinding: 0, drop: 0, store: 0 };
    const notifications = { capabilities: async () => ({ notifications: 2 }), storeCredential: async () => { c.store++; return true; }, dropCredential: async () => { c.drop++; },
      clear: async () => { c.clear++; }, checkBinding: async () => { c.checkBinding++; return 'active'; } };
    const plugin = { checkPermissions: async () => ({ receive: 'granted' }), requestPermissions: async () => ({ receive: 'granted' }), addListener: async () => ({ remove: async () => {} }),
      register: async () => {}, unregister: async () => {}, createChannel: async () => {} };
    const storage = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
    createPushReconciler({ plugin, http: globalThis.__r5.http, boundary, platform: () => 'android', storage, notifications, checkBinding: notifications.checkBinding });
    const prior = { session_start: null, session_ended: '28', logout: '28', account_change: '28', restricted: '28', none: '28' }[reason];
    const next = { session_start: '28', session_ended: null, logout: null, account_change: '30', restricted: '28', none: null }[reason];
    if (prior) { boundary.reset(prior, { reason: 'session_start' }); await tick(5); }
    c.clear = 0; c.checkBinding = 0;
    if (reason === 'none') boundary.reset(next); else boundary.reset(next, { reason });
    await tick(20);
    return done({ ...c });
  }
  if (scenario.startsWith('events.')) {
    const ev = scenario.slice('events.'.length);
    const A = (await import('./auth-events.mjs')).default;
    const fns = {};
    for (const [n, src] of Object.entries(A.fns)) { try { fns[n] = new Function(src + '\nreturn ' + n + ';')(); } catch { /* not pure */ } }
    const evalExpr = (expr, vars) => {
      if (!expr) return null;
      const scope = new Proxy({}, { has: (t, k) => typeof k === 'string' && !(k in globalThis), get: (t, k) => (typeof k === 'symbol' ? undefined : vars(k)) });
      try { return new Function('scope', 'with (scope) { return (' + expr + '); }')(scope); } catch (e) { return 'EVAL_ERROR: ' + e.message; }
    };
    const varsFor = ({ explicit = null, prev = null, next = null, err = null }) => (k) => {
      if (k in fns) return fns[k];
      if (k === 'reason') return explicit;
      if (/^(err|error|e|failure)$/.test(k)) return err;
      if (/prev/i.test(k)) return prev;
      if (/next|native|account/i.test(k)) return next;
      return undefined;
    };
    const final = ({ explicitExpr, prev, next, err }) => {
      const explicit = explicitExpr ? evalExpr(explicitExpr, varsFor({ prev, next, err })) : null;
      return A.defaultExpr ? evalExpr(A.defaultExpr, varsFor({ explicit, prev, next, err })) : explicit;
    };
    const { createPushReconciler } = await import('./' + E.reconciler);
    const store = new Map();
    const storage = () => ({ getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } });
    const counts = { clear: 0, checkBinding: 0 };
    const mk = (boundary) => {
      const listeners = {};
      const plugin = { checkPermissions: async () => ({ receive: 'granted' }), requestPermissions: async () => ({ receive: 'granted' }),
        addListener: async (name, cb) => { listeners[name] = cb; return { remove: async () => {} }; },
        register: async () => { setTimeout(() => listeners.registration && listeners.registration({ value: 'fcm-token-1' }), 0); },
        unregister: async () => {}, createChannel: async () => {} };
      const registration = { installationId: '00000000-0000-4000-8000-000000000001', platform: 'android', attachmentTag: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
        notificationsEnabled: true, expiresAt: '2027-01-01T00:00:00.000Z', protocol: 2,
        display: { credential: 'rpd1.AAAAAAAA.BBBBBBBB', expiresAt: '2026-11-01T00:00:00.000Z', detailsPath: '/rora/main/push/display',
          avatarPath: '/rora/main/push/display/avatar', bindingPath: '/rora/main/push/display/binding', conversationSecret: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE' } };
      const http = { post: async (url) => (/\/push\/installations$/.test(url) ? { data: { registration } } : { data: {} }) };
      const notifications = { capabilities: async () => ({ notifications: 2 }), storeCredential: async () => true, dropCredential: async () => {},
        clear: async () => { counts.clear++; }, checkBinding: async () => { counts.checkBinding++; return 'active'; } };
      return createPushReconciler({ plugin, http, boundary, platform: () => 'android', storage, notifications, checkBinding: notifications.checkBinding, timeoutMs: 2000, cooldownMs: 0 });
    };
    const signIn = final({ explicitExpr: null, prev: null, next: '28' });
    const b1 = boundaryMod.createSessionBoundary();
    const r1 = mk(b1);
    if (signIn == null) b1.reset('28'); else b1.reset('28', { reason: signIn });
    await tick(5);
    const enrolled = (await within(r1.sync({}), 3000))?.state || 'unknown';
    await tick(5);
    counts.clear = 0; counts.checkBinding = 0;
    let reason;
    if (ev === 'coldStart') {
      const b2 = boundaryMod.createSessionBoundary();
      mk(b2);
      reason = signIn;
      if (reason == null) b2.reset('28'); else b2.reset('28', { reason });
    } else {
      const spec = { e401: { x: A.events.e401, next: null, err: { response: { status: 401, data: { code: 'not_authenticated' } } } },
        e440: { x: A.events.e440, next: null, err: { response: { status: 440, data: {} } } },
        logout: { x: A.events.logout, next: null }, accountChange: { x: null, next: '30' }, restricted: { x: A.events.restricted, next: '28' } }[ev];
      reason = spec.x && spec.x.via === 'reset'
        ? (spec.x.expr ? evalExpr(spec.x.expr, varsFor({ prev: '28', next: spec.next })) : null)
        : final({ explicitExpr: spec.x ? spec.x.expr : null, prev: '28', next: spec.next, err: spec.err || null });
      if (reason == null) b1.reset(spec.next); else b1.reset(spec.next, { reason });
    }
    await tick(20);
    return done({ reason, enrolled, clear: counts.clear, checkBinding: counts.checkBinding });
  }
  if (scenario.startsWith('binding.') || scenario === 'store.bindingPath') {
    S.platform = 'android';
    S.deviceImpl = { clearNotificationState: async () => ({}), setNotificationCredential: async () => ({}) };
    const status = scenario.slice('binding.'.length);
    if (scenario.startsWith('binding.') && status !== 'missing') S.deviceImpl.notificationBindingStatus = status === 'reject'
      ? async () => { throw Object.assign(new Error('offline'), { code: 'NETWORK' }); } : async () => ({ status });
    const bridge = await import('./' + E.bridge);
    if (scenario === 'store.bindingPath') {
      if (typeof bridge.storeNotificationCredential !== 'function') return done({ noExport: true });
      const display = { credential: 'rpd1.AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBB', expiresAt: '2026-11-01T21:00:00.000Z', detailsPath: '/rora/main/push/display',
        avatarPath: '/rora/main/push/display/avatar', bindingPath: '/rora/main/push/display/binding', conversationSecret: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE' };
      const returned = await within(bridge.storeNotificationCredential(display, 'a1b2c3d4e5f60718293a4b5c6d7e8f90'));
      const call = S.calls.find((x) => x[0] === 'setNotificationCredential');
      return done({ returned, args: call ? call[1] : null });
    }
    if (typeof bridge.checkNotificationBinding !== 'function') return done({ noExport: true });
    const returned = await within(bridge.checkNotificationBinding());
    await tick(10);
    return done({ returned, cleared: S.calls.filter((x) => x[0] === 'clearNotificationState').length, calls: S.calls.map((x) => x[0]) });
  }
  if (scenario.startsWith('badge.')) {
    const ios = scenario.includes('.ios.');
    S.platform = ios ? 'ios' : 'android';
    S.deviceImpl = { setBadgeCount: async () => ({ applied: true }), clearConversationNotifications: async () => ({}), reconcileNotifications: async () => ({}),
      notificationBindingStatus: async () => ({ status: 'active' }), clearNotificationState: async () => ({}) };
    const nb = boundaryMod.nativeSessionBoundary;
    if (nb) nb.reset('28', { reason: 'session_start' });
    const answerAccount = scenario === 'badge.ios.mismatch' ? 30 : 28;
    const late = scenario === 'badge.ios.lateLogout' || scenario === 'badge.ios.sameAccountRelogin';
    S.routes['GET /rora/main/push/badge'] = async () => { if (late) await tick(60); return { data: { badge: 5, messages: 3, inbox: 2, account: answerAccount } }; };
    const mods = [];
    for (const e of [E.bridge, ...(E.badge || [])].filter(Boolean)) { try { mods.push([e, await import('./' + e)]); } catch (err) { mods.push([e, { __loadError: String(err.message) }]); } }
    const driven = [];
    const drive = async () => {
      for (const [e, m] of mods) for (const [name, fn] of Object.entries(m)) {
        if (typeof fn !== 'function' || /^(set|clear|reset|dispose|stop|create|__)/i.test(name)) continue;
        if (!/badge|syncNotificationState|conversationRead|foreground|onResume|onActive/i.test(name)) continue;
        driven.push(name);
        await within(fn(name === 'conversationRead' ? '812' : undefined), 150);
        await within(fn({ force: true }), 150);
      }
      for (const [ev, cb] of S.listeners) if (/appStateChange/.test(ev)) { driven.push('App.' + ev); await within(cb({ isActive: true }), 150); }
      for (const [ev, cb] of S.listeners) if (/^resume$/.test(ev)) { driven.push('App.' + ev); await within(cb(), 150); }
    };
    const pending = drive();
    if (late) {
      await tick(5);
      if (nb) nb.reset(null, { reason: 'logout' });
      // Signed out: any later read is refused, as the server would; only the in-flight answer is under test.
      if (scenario === 'badge.ios.lateLogout') S.routes['GET /rora/main/push/badge'] = async () => { throw Object.assign(new Error('401'), { response: { status: 401, data: {} } }); };
      if (scenario === 'badge.ios.sameAccountRelogin' && nb) nb.reset('28', { reason: 'session_start' });
    }
    await pending; await tick(120);
    return done({ badgeGets: S.http.filter((x) => x[0] === 'GET' && /\/push\/badge/.test(x[1])).length, setBadge: S.calls.filter((x) => x[0] === 'setBadgeCount').map((x) => x[1]),
      driven: [...new Set(driven)], loadErrors: mods.filter(([, m]) => m.__loadError).map(([e, m]) => e + ': ' + m.__loadError) });
  }
  return done({ error: 'unknown scenario ' + scenario });
}
main().catch((e) => done({ error: String(e && e.stack || e).split('\n').slice(0, 3).join(' | ').slice(0, 300) }));
`;
}
