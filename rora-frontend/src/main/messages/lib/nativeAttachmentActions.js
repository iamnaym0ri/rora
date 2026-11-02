import { stageTransport } from '../../../platform/stageTransport.js';
import { createReliableActions } from '../../../platform/reliableActions.js';
import { checkAttachment } from './attachmentTypes.js';
import { unusableFileCode, unusableFileError } from '../../../platform/mediaRefusal.js';
import { describeAttachment, sameAttachmentSource, validAttachmentName, validateMainStagedFields, MAIN_STAGE_LIMITS } from './mainAttachmentActions.js';

export const NATIVE_STAGED_ENDPOINT = '/rora/main/messages/look-into/operations/:operationId/send';
const FORMAT = 'native-staged-v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (code, message) => Object.assign(new Error(message), { code });
export function nativeAttachmentRefusal(row) {
  return row?.fileRefusal || (row?.stopped && row?.failureStatus === 400 && unusableFileCode(row.failureCode) ? row.failureCode : '');
}
export function nativeMediaRemoved(row) {
  // This adapter sets allowFirstRefusal=false. A failed fileRefusal is thus
  // the explicit definite/not_committed receipt, not a bare upload 400 or an
  // uncertain earlier attempt. Preserve that distinction after a restart.
  return row?.kind === 'native_message' && row.state === 'failed'
    && row.fileRefusal === 'invalid_media_bytes' && !row.committedUnavailable;
}
function fieldsOf(snapshot) {
  if (snapshot?.format !== FORMAT) throw fail('operation_format', 'Unsupported saved native submission.');
  const { verseKey, verseId, ...main } = snapshot.fields || {};
  if (!/^[a-z][a-z0-9_]{0,49}$/.test(verseKey || '') || !UUID.test(main.threadId || '')
    || (verseId != null && (!Number.isSafeInteger(verseId) || verseId <= 0)) || (verseKey === 'aesthetic_club' && verseId == null) || (main.replyToMessageId != null && !UUID.test(main.replyToMessageId))) {
    throw fail('invalid_attachment_identity', 'This saved submission has an invalid Verse destination.');
  }
  validateMainStagedFields(main);
  return snapshot.fields;
}
function receipt(data, id) {
  if (data?.state !== 'committed' || data.operationId !== id || !UUID.test(data.resultId || '')
    || !Number.isFinite(Date.parse(data.createdAt)) || data.refreshThread !== true) {
    throw fail('attachment_receipt_invalid', 'The original submission needs reconciliation. Its saved information is kept.');
  }
  return { operation: data, refreshThread: true };
}
export function createNativeAttachmentActions({ store, boundary, http, isReleased = () => false, now = Date.now, uuid, notify }) {
  http = stageTransport(http);
  const released = () => { if (!isReleased()) throw fail('attachment_release_pending', 'Attachment delivery is not available in this version. Your saved submission is kept.'); };
  const readOperation = async (row, config = {}) => {
    const fields = fieldsOf(row.snapshot);
    // Safe status remains available after a release rollback. Exact saved JSON;
    // filenames/text never enter a URL, and no Main status/cancel route is used.
    let response;
    try { response = await http.post(`/rora/main/messages/look-into/operations/${row.id}/status`, fields,
      { ...config, timeout: MAIN_STAGE_LIMITS.readTimeoutMs, headers: { 'Cache-Control': 'no-store' } }); }
    catch (error) {
      if (error?.response?.status === 404) throw fail('attachment_status_unavailable', 'The native receipt could not be read. Keep this saved submission.');
      throw error;
    }
    const data = response.data;
    if (data?.state === 'absent' && data.operationId === row.id && data.reconciliationRequired === true) {
      throw Object.assign(fail('operation_not_found', 'No receipt is visible yet.'), { response: { status: 404, data: { code: 'operation_not_found' } } });
    }
    return { data: { result: receipt(data, row.id) } };
  };
  const transport = {
    post: async (url, body, config = {}) => {
      if (url !== NATIVE_STAGED_ENDPOINT) throw fail('operation_format', 'Native submissions have no remote cancel endpoint.');
      released();
      const fields = fieldsOf(body.snapshot), id = config.headers?.['Idempotency-Key'];
      if (!UUID.test(id || '')) throw fail('invalid_attachment_identity', 'Invalid saved operation identity.');
      const guard = () => { if (config.signal?.aborted) throw fail('operation_interrupted', 'Submission interrupted. Check its outcome.'); released(); };
      let files;
      for (const [index, ref] of fields.stagedAttachments.entries()) {
        guard();
        const route = `/rora/main/messages/look-into/${encodeURIComponent(fields.verseKey)}/threads/${fields.threadId}/uploads/${id}/${ref.slot}`;
        const params = fields.verseId == null ? {} : { verseId: fields.verseId };
        let stage = (await http.post(`${route}/status`, { source: ref.source }, { signal: config.signal, params, timeout: MAIN_STAGE_LIMITS.readTimeoutMs, headers: { 'Cache-Control': 'no-store' } })).data;
        guard();
        if (stage?.state === 'published') {
          try { return { data: (await readOperation({ id, snapshot: body.snapshot }, config)).data.result }; }
          catch { throw fail('attachment_reconciliation_required', 'The published attachment needs message reconciliation. Keep this submission.'); }
        }
        if (stage?.state === 'absent' && !http.stageInFlight(route)) {
          files ??= typeof body.files === 'function' ? await body.files() : body.files;
          guard();
          const file = files?.[index];
          if (!(file instanceof File) || !sameAttachmentSource(await describeAttachment(file), ref.source)) {
            throw fail('attachment_reselect', 'Reselect the same attachment files, then retry the saved submission. Its text has been kept.');
          }
          guard();
          const form = new FormData(); form.append('source', JSON.stringify(ref.source)); form.append('attachment', file, ref.source.name);
          stage = (await http.post(route, form, { signal: config.signal, params, timeout: MAIN_STAGE_LIMITS.uploadTimeoutMs })).data;
          guard();
        }
        if (stage?.state !== 'stored' || stage.attachment?.slot !== ref.slot || !sameAttachmentSource(stage.attachment?.source, ref.source)
          || !Number.isFinite(Date.parse(stage.expiresAt)) || Date.parse(stage.expiresAt) <= now()) {
          throw fail('attachment_stage_invalid', 'Attachment storage is not confirmed. Check the saved submission.');
        }
      }
      guard();
      const response = await http.post(`/rora/main/messages/look-into/operations/${id}/send`, fields, { signal: config.signal, timeout: MAIN_STAGE_LIMITS.readTimeoutMs });
      if (response.data?.success !== true) throw fail('attachment_receipt_invalid', 'Message acceptance is not confirmed.');
      return { data: receipt(response.data.operation, id) };
    },
  };
  const actions = createReliableActions({ store, boundary, http: transport, readOperation, allowFirstRefusal: false, now, uuid, notify,
    attemptTimeoutMs: MAIN_STAGE_LIMITS.maxFiles * (MAIN_STAGE_LIMITS.uploadTimeoutMs + MAIN_STAGE_LIMITS.readTimeoutMs) + 2 * MAIN_STAGE_LIMITS.readTimeoutMs,
    buildBody: (snapshot, files) => ({ snapshot, files }),
  });
  return { ...actions,
    run(account, scope, options = {}) {
      const row = actions.get(account, scope);
      if (options.snapshot || row?.endpoint !== NATIVE_STAGED_ENDPOINT || row?.kind !== 'native_message') throw fail('operation_format', 'No compatible saved native submission was found.');
      fieldsOf(row.snapshot);
      return actions.run(account, scope, options).catch(async error => {
        if (unusableFileError(error)) {
          // A rejected file cannot be retried. Earlier slots/attempts may still
          // exist: stop locally, preserving the exact operation and status read.
          // Never turn this into proof that the message did not commit.
          await actions.stop(account, scope);
        }
        throw error;
      });
    },
    async cancelOperation(account, scope) {
      const row = actions.get(account, scope);
      if (!row?.attempts) return actions.cancelOperation(account, scope);
      // Local stop preserves uncertain evidence; never invent server cancellation.
      await actions.stop(account, scope);
      return { state: 'remove_pending' };
    },
    discard(account, scope) { return actions.get(account, scope)?.attempts ? false : actions.discard(account, scope); },
    async prepareAttachments(account, scope, { files, ...fields }, composing) {
      released();
      const version = boundary.capture();
      const guard = () => { if (!boundary.current(version) || String(boundary.account()) !== String(account)) throw fail('account_changed', 'The active account changed.'); };
      guard();
      if (actions.get(account, scope)) throw fail('operation_pending', 'Recover the previous saved submission first.');
      if (!Array.isArray(files) || files.length < 1 || files.length > MAIN_STAGE_LIMITS.maxFiles) throw fail('invalid_attachment_source', 'Select one to five attachments.');
      const checked = files.map(file => {
        const value = checkAttachment(file, 'chat', { released: true });
        if (!(file instanceof File) || !value.ok || !validAttachmentName(file.name)) throw fail('invalid_attachment_source', 'Attachment size, type or filename is not supported.');
        return value.file;
      });
      const refs = [];
      if (composing && (!UUID.test(composing.id) || composing.refs?.length !== checked.length)) throw fail('invalid_attachment_identity', 'Invalid composing operation.');
      for (const [slot, file] of checked.entries()) { const source = await describeAttachment(file); guard();
        if (composing && !sameAttachmentSource(composing.refs[slot]?.source, source)) throw fail('invalid_attachment_source', 'Attachment selection changed.');
        refs.push({ slot: composing?.refs[slot]?.slot ?? slot, source }); }
      const snapshot = { format: FORMAT, fields: { ...fields, stagedAttachments: refs }, files: refs.map(({ source }) => ({ field: 'attachments', name: source.name, type: source.type, size: source.size, digest: source.sha256 })) };
      fieldsOf(snapshot);
      const row = actions.prepare(account, scope, { snapshot, kind: 'native_message', endpoint: NATIVE_STAGED_ENDPOINT, operationId: composing?.id });
      await actions.persist(account, version);
      return { row, liveFiles: checked };
    },
  };
}
