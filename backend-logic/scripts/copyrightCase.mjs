// Existing private case index + current VPS authority. No email transport or
// public case endpoint: drafts are private, sent correspondence is referenced.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';
import { logger } from '../shared/logger.js';
import { privateCaseDirectory } from '../shared/privacyResponse.js';
import { appendCaseSnapshot, readCaseSnapshots, updateCaseSnapshot } from '../shared/legalCaseWorkflow.js';
import { receiveCopyrightCase, advanceCopyrightCase, copyrightDraft } from '../shared/copyrightCaseWorkflow.js';

export function copyrightDatabaseAuthority(db) {
  async function change(active, use, caseReference, actorId, assessmentRef, reviewAt) {
    const result = await db.query('SELECT set_copyright_use_restriction_v1($1,$2,$3,$4,$5,$6,$7,$8) generation',
      [caseReference, use.sourceTable, use.sourceId, use.objectId, actorId, active, assessmentRef, reviewAt]);
    const generation = result.rows[0].generation;
    return { generation, state: active ? 'copyright_restricted_purge_pending' : 'copyright_released_subject_to_current_authority', complete: false };
  }
  return {
    restrict: (...args) => change(true, ...args), release: (...args) => change(false, ...args),
    progress: async generation => {
      if (!generation) throw new Error('purge_generation_required');
      const result = await db.query('SELECT media_delivery_progress_v1($1) progress', [generation]);
      return { generation, ...result.rows[0].progress };
    },
  };
}
export async function runCopyrightOperation(db, spec) {
  const actor = await db.query("SELECT id FROM privileged_accounts WHERE id=$1 AND tier IN ('root','admin') AND status='active'", [spec.actorId]);
  if (!actor.rowCount) throw new Error('copyright_operator_required');
  const directory = await privateCaseDirectory(spec.directory);
  if (spec.operation === 'review_evidence') {
    const result = await db.query('SELECT review_copyright_evidence_v1($1,$2,$3,$4,$5) objects', [spec.caseReference,spec.actorId,spec.assessmentRef,spec.reviewAt,spec.until]);
    return { reference: spec.caseReference, status: 'evidence_retention_reviewed', objects: result.rows[0].objects };
  }
  if (spec.operation === 'receive') {
    const item = receiveCopyrightCase(spec);
    await appendCaseSnapshot(directory, item);
    return { reference: item.reference, status: item.status };
  }
  if (spec.operation === 'draft') {
    const item = (await readCaseSnapshots(directory)).filter(x => x.reference === spec.caseReference).at(-1);
    if (!item || item.category !== 'copyright') throw new Error('copyright_case_not_found');
    const draft = copyrightDraft(item, spec.kind);
    const output = path.join(directory, `${item.reference}-${spec.kind}-${Date.now()}.json`);
    await fs.writeFile(output, JSON.stringify({ ...draft, affectedUse: item.use, counterWindow: item.counter }, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    return { reference: item.reference, state: 'private_draft_not_sent' };
  }
  const item = await updateCaseSnapshot(directory, spec.caseReference, previous => advanceCopyrightCase(previous, spec.operation, spec, copyrightDatabaseAuthority(db)));
  return { reference: item.reference, status: item.status };
}
async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map(value => { const i = value.indexOf('='); return [value.slice(2, i), value.slice(i + 1)]; }));
  if (!['production', 'rehearsal'].includes(args.target) || !path.isAbsolute(args.input || '') || !path.isAbsolute(args['env-file'] || '')) throw new Error('explicit_target_and_private_input_required');
  const info = await fs.lstat(args.input);
  if (!info.isFile() || info.isSymbolicLink() || info.mode & 0o077) throw new Error('input_file_must_be_private_0600');
  const env = dotenv.parse(await fs.readFile(args['env-file'])), url = new URL(env.DATABASE_URL);
  if (args.target === 'production' && (url.hostname !== 'rora-data-vps.tail3e8e6b.ts.net' || url.pathname !== '/postgres')) throw new Error('unexpected_production_target');
  if (args.target === 'rehearsal' && (url.pathname !== '/rora_user_media_proof_20260910' || !['127.0.0.1','172.20.0.3'].includes(url.hostname))) throw new Error('unexpected_rehearsal_target');
  const db = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10000, statement_timeout: 15000, application_name: 'rora_copyright_review' });
  try { await db.connect(); const result = await runCopyrightOperation(db, JSON.parse(await fs.readFile(args.input, 'utf8'))); logger.info({ result }, 'Copyright case updated; no message sent by this tool'); }
  finally { await db.end(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { logger.error({ code: error.code || error.message }, 'Copyright operation failed'); process.exitCode = 1; });
