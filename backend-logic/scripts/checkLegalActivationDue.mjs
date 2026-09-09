// Is the upcoming Terms/Privacy pair due, and is everything it needs actually
// in place? Read-only. It changes nothing and it is safe to run on a schedule.
//
// This exists so activation does not depend on a person — or an agent —
// remembering a date thirty days out. The date itself is not a constant
// anywhere in this repository: it is derived from the recorded publication and
// delivery events, so the only way to know it is to ask the database.
//
// Activation needs two things and this script deliberately performs neither:
//   1. the database selection swap, through activateLegalCatalog.mjs, and
//   2. a deployment carrying catalog.next.json installed as catalog.json,
//      because the app and the frontend read the selected documents from that
//      file at build time.
// Reporting that activation is due is not the same as activation happening.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import pg from 'pg';
import dotenv from 'dotenv';
import { readLegalRelease, inspectLegalServing } from '../../shared/legal/releaseGuard.mjs';
import { transitionFiles, transitionPostlude } from './applyLegalMigration.mjs';


// The decision itself takes no database and no clock of its own, so every
// branch — including the ones that only happen weeks from now — can be tested.
export function decideActivation({ notice, selected, today, blockers = [] }) {
  if (!notice) return { state: 'no_upcoming_notice_recorded', blockers };
  if (selected && selected.terms_id === notice.terms_id && selected.privacy_id === notice.privacy_id) return { state: 'already_active', blockers: [] };
  if (!notice.effective_date) return { state: 'awaiting_notice_events', blockers };
  const effectiveDate = String(notice.effective_date).slice(0, 10);
  if (effectiveDate > today) {
    return { state: 'not_yet_due', effectiveDate, blockers,
      daysRemaining: Math.ceil((Date.parse(`${effectiveDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) };
  }
  return { state: blockers.length ? 'due_but_blocked' : 'due_and_ready', effectiveDate, blockers };
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const opts = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));

async function main() {
  if (!path.isAbsolute(opts['env-file'] || '')) throw new Error('absolute_env_file_required');
  const env = dotenv.parse(fs.readFileSync(opts['env-file']));
  const url = new URL(env.DATABASE_URL);
  if (url.hostname !== 'rora-data-vps.tail3e8e6b.ts.net' || url.pathname !== '/postgres') throw new Error('unexpected_production_target');

  const { catalog, release } = readLegalRelease();
  const blockers = [];

  // The documents this deployment serves must still be attestable, and the
  // pair we are about to make current must be the one that was reviewed.
  blockers.push(...inspectLegalServing(catalog).map((issue) => `serving:${issue}`));
  for (const kind of ['terms', 'privacy']) {
    const id = catalog.upcoming?.[kind];
    if (!id || id !== release.intendedSelection?.[kind]) { blockers.push(`upcoming_${kind}_not_the_reviewed_pair`); continue; }
    const doc = catalog.documents?.[id];
    if (!doc || createHash('sha256').update(doc.contentText || '').digest('hex') !== release.documentHashes?.[kind]) blockers.push(`upcoming_${kind}_content_mismatch`);
  }
  for (const [key, value] of Object.entries(release.requirements || {})) if (value !== true) blockers.push(`requirement:${key}`);

  const db = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10_000, application_name: 'rora_legal_activation_due_check' });
  const verdict = { checkedAt: new Date().toISOString(), target: url.hostname };
  try {
    await db.connect();
    // Before its transition runs the table does not exist. That is a state to
    // name, not an error to throw: it is where every deployment starts.
    let notice = null;
    try {
      notice = (await db.query('SELECT terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0] || null;
    } catch (error) { if (error.code !== '42P01') throw error; }
    if (!notice) {
      const decision = decideActivation({ notice, today: new Date().toISOString().slice(0, 10), blockers });
      verdict.state = decision.state;
      verdict.detail = '2026-09-09_legal_upcoming_notice.sql has not been applied, so there is no recorded upcoming pair and no date to be due.';
      return report(verdict, blockers, 0);
    }
    verdict.notice = notice;
    // Every registered transition must be in the ledger; the pair cannot become
    // current on a schema that does not yet hold it.
    const ledger = new Map((await db.query('SELECT id,sha256 FROM public.rora_legal_migrations')).rows.map((r) => [r.id, r.sha256]));
    for (const file of [...transitionFiles, ...transitionPostlude]) {
      const source = fs.readFileSync(path.join(root, 'backend-logic/scripts/sql', file), 'utf8');
      const hash = createHash('sha256').update(source).digest('hex');
      const applied = ledger.get(`2026-09-07:transition:${file}`);
      if (!applied) blockers.push(`transition_pending:${file}`);
      else if (applied !== hash) blockers.push(`transition_changed:${file}`);
    }
    const selected = (await db.query('SELECT terms_id,privacy_id FROM public.legal_current_documents WHERE singleton')).rows[0] || null;
    verdict.currentlySelected = selected;
    const today = new Date().toISOString().slice(0, 10);
    const decision = decideActivation({ notice, selected, today, blockers });
    Object.assign(verdict, decision, { today });
    if (decision.state === 'awaiting_notice_events') {
      verdict.detail = notice.published_at || notice.notified_at
        ? 'One event is recorded; the date is derived only when both are.'
        : 'Neither publication nor delivery has been recorded, so no date exists yet. That is the intended state before the notice goes out.';
    }
    return report(verdict, decision.blockers, decision.state === 'due_but_blocked' ? 1 : 0);
  } finally { await db.end().catch(() => {}); }
}

function report(verdict, blockers, code) {
  verdict.blockers = blockers;
  if (verdict.state === 'due_and_ready') {
    verdict.nextSteps = [
      'node -- backend-logic/scripts/activateLegalCatalog.mjs --target=production --transition-window=controlled --env-file=<absolute> --receipt=<absolute private path>',
      'Deploy the commit that installs docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json as shared/legal/catalog.json, so the app and the frontend serve the pair the database now selects.',
    ];
  }
  process.stdout.write(JSON.stringify(verdict, null, 2) + '\n');
  process.exitCode = code;
}

// Importing this for its decision function must not open a database.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { process.stderr.write(JSON.stringify({ error: error.code || error.message }) + '\n'); process.exitCode = 2; });
}
