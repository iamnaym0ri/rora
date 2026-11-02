import { createReliableActions } from '../../../platform/reliableActions.js';
import { ATTACHMENT_RULES, checkAttachment } from './attachmentTypes.js';
import { boundedStageTask, stageTransport } from '../../../platform/stageTransport.js';

// C-8.2a is wired behind the shared attachment release gate. Only matching
// backend/operator receipts permit its source-bound activation.
export const MAIN_STAGED_ENDPOINT = '/rora/main/messages/send-staged';
export const MAIN_STAGE_LIMITS = Object.freeze({ fileBytes: 50_000_000, selectedBytes: 250_000_000,
  maxFiles: 5, bodyBytes: 51_048_576, uploadTimeoutMs: 240_000, readTimeoutMs: 30_000 });
const FORMAT = 'main-staged-v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (code, message) => Object.assign(new Error(message), { code });
const interrupted = () => fail('operation_interrupted', 'Submission interrupted. Check its outcome before retrying.');
const needsFile = () => fail('attachment_reselect', 'Reselect the same attachment files, then retry the saved submission. Its text has been kept.');
const canonicalType = type => {
  const normalized = String(type || '').split(';')[0].trim().toLowerCase();
  return normalized === 'image/jpg' ? 'image/jpeg' : normalized;
};
export const validAttachmentName = name => typeof name === 'string' && name.length > 0 && name.length <= 255 && name.trim()
  && !Array.from(name).some(c => c === '/' || c === '\\' || c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
export const sameAttachmentSource = (a, b) => a && b && ['name', 'type', 'size', 'sha256'].every(k => a[k] === b[k]);
const validName = validAttachmentName;
const sameSource = sameAttachmentSource;
const descriptors = new WeakMap();
export async function describeAttachment(file) {
  if (!descriptors.has(file)) descriptors.set(file, boundedStageTask(async () => ({ name: file.name, type: canonicalType(file.type), size: file.size,
    sha256: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('') })));
  try { return { ...await descriptors.get(file) }; } catch (error) { descriptors.delete(file); throw error; }
}
const describe = describeAttachment;
export function validateMainStagedFields(fields) {
  if (!fields || !(UUID.test(String(fields.threadId ?? '')) || /^[1-9][0-9]{0,15}$/.test(String(fields.threadId ?? '')))
    || Object.keys(fields).some(k => !['threadId', 'text', 'replyToMessageId', 'gif', 'stagedAttachments'].includes(k))) {
    throw fail('invalid_attachment_identity', 'This saved submission has an invalid Main destination.');
  }
  const refs = fields.stagedAttachments;
  if (!Array.isArray(refs) || refs.length < 1 || refs.length > MAIN_STAGE_LIMITS.maxFiles || new Set(refs.map(r => r?.slot)).size !== refs.length) throw fail('invalid_attachment_source', 'Invalid saved attachment slots.');
  for (const ref of refs) {
    const s = ref?.source;
    if (!Number.isInteger(ref?.slot) || ref.slot < 0 || ref.slot >= MAIN_STAGE_LIMITS.maxFiles || Object.keys(ref).some(k => !['slot', 'source'].includes(k))
      || !s || Object.keys(s).length !== 4 || !validName(s.name) || !ATTACHMENT_RULES.chat.mimes.includes(s.type)
      || !Number.isInteger(s.size) || s.size < 1 || s.size > MAIN_STAGE_LIMITS.fileBytes || !/^[a-f0-9]{64}$/.test(s.sha256 || '')) {
      throw fail('invalid_attachment_source', 'Invalid saved attachment source.');
    }
  }
  return refs;
}
const validateFields = validateMainStagedFields;

export function mainAttachmentInput(body) {
  if (!(body instanceof FormData)) throw fail('invalid_attachment_source', 'Select attachments before preparing a staged message.');
  const input = { files: [] };
  for (const [key, value] of body.entries()) {
    if (key === 'attachments' && value instanceof File) input.files.push(value);
    else if (['threadId', 'text', 'replyToMessageId', 'gif'].includes(key) && typeof value === 'string' && !Object.hasOwn(input, key)) {
      if (key === 'gif') {
        try { input.gif = JSON.parse(value); } catch { throw fail('invalid_attachment_source', 'Invalid saved GIF metadata.'); }
      } else input[key] = value;
    } else throw fail('invalid_attachment_source', 'Invalid staged message fields.');
  }
  return input;
}

/** Main-only staging integrated with the existing journal/status/cancel engine.
 * Activation is deliberately closed by default; no server capability is inferred
 * from a 200 response, arbitrary environment flag or another surface's route.
 */
export function createMainAttachmentActions({ store, boundary, http, isReleased = () => false, now = Date.now, uuid, notify }) {
  http = stageTransport(http);
  const released = () => { if (!isReleased()) throw fail('attachment_release_pending', 'Attachment delivery is not available in this version. Your saved submission is kept.'); };
  const reconcile = async (id, config) => {
    try {
      const receipt = await http.get(`/rora/main/actions/main_message/${id}`, { ...config, timeout: MAIN_STAGE_LIMITS.readTimeoutMs });
      return { data: receipt.data.result, reconciled: true };
    } catch {
      // A published stage/committed response is not disproved by a missing or
      // denied receipt. In particular, do not classify its 404 as first refusal.
      throw fail('attachment_reconciliation_required', 'The original message needs reconciliation. Keep this saved submission.');
    }
  };
  const transport = {
    get: (url, config = {}) => http.get(url, { ...config, timeout: MAIN_STAGE_LIMITS.readTimeoutMs }),
    post: async (url, body, config = {}) => {
      // The engine's explicit cancellation remains available after rollback.
      if (/^\/rora\/main\/actions\/main_message\/[0-9a-f-]+\/cancel$/i.test(url)) return http.post(url, body, config);
      if (url !== MAIN_STAGED_ENDPOINT || body?.snapshot?.format !== FORMAT) throw fail('operation_format', 'Unsupported saved attachment submission.');
      released();
      const fields = body.snapshot.fields, refs = validateFields(fields), id = config.headers?.['Idempotency-Key'];
      if (!UUID.test(id || '')) throw fail('invalid_attachment_identity', 'Invalid saved operation identity.');
      const guard = () => { if (config.signal?.aborted) throw interrupted(); released(); };
      let files;
      try {
        for (const [index, ref] of refs.entries()) {
          guard();
          const route = `/rora/main/messages/threads/${fields.threadId}/uploads/${id}/${ref.slot}`;
          const status = await http.post(`${route}/status`, { source: ref.source }, { signal: config.signal, timeout: MAIN_STAGE_LIMITS.readTimeoutMs, headers: { 'Cache-Control': 'no-store' } });
          guard();
          if (status.data?.state === 'published') return await reconcile(id, config);
          let stage = status.data;
          if (stage?.state === 'absent' && !http.stageInFlight(route)) {
            files ??= typeof body.files === 'function' ? await body.files() : body.files;
            guard();
            const file = files?.[index];
            if (!(file instanceof File) || !sameSource(await describe(file), ref.source)) throw needsFile();
            guard();
            const form = new FormData(); form.append('source', JSON.stringify(ref.source)); form.append('attachment', file, ref.source.name);
            stage = (await http.post(route, form, { signal: config.signal, timeout: MAIN_STAGE_LIMITS.uploadTimeoutMs })).data;
            guard();
          }
          if (stage?.state !== 'stored' || stage.attachment?.slot !== ref.slot || !sameSource(stage.attachment?.source, ref.source)
            || !Number.isFinite(Date.parse(stage.expiresAt)) || Date.parse(stage.expiresAt) <= now()) {
            throw fail('attachment_stage_invalid', 'Attachment storage is not confirmed. Check the saved submission before retrying.');
          }
        }
        guard();
        return await http.post(MAIN_STAGED_ENDPOINT, fields, { ...config, timeout: MAIN_STAGE_LIMITS.readTimeoutMs });
      } catch (error) {
        if (config.signal?.aborted) throw interrupted();
        if (error?.response?.status === 409 && error?.response?.data?.code === 'operation_already_committed') return reconcile(id, config);
        throw error; // Never fallback to /messages/send or change operation ID.
      }
    },
  };
  const actions = createReliableActions({ store, boundary, http: transport, now, uuid, notify,
    // Sequential uploads bound memory independently of the selection count.
    attemptTimeoutMs: MAIN_STAGE_LIMITS.maxFiles * (MAIN_STAGE_LIMITS.uploadTimeoutMs + MAIN_STAGE_LIMITS.readTimeoutMs) + 2 * MAIN_STAGE_LIMITS.readTimeoutMs,
    buildBody: (snapshot, files) => ({ snapshot, files }),
  });
  return { ...actions,
    run(account, scope, options = {}) {
      const row = actions.get(account, scope);
      if (options.snapshot || !row || row.kind !== 'main_message' || row.endpoint !== MAIN_STAGED_ENDPOINT || row.snapshot?.format !== FORMAT) {
        throw fail('operation_format', 'No compatible saved Main attachment submission was found.');
      }
      return actions.run(account, scope, options);
    },
    async prepareAttachments(account, scope, { files, ...fields }, composing) {
      released();
      const version = boundary.capture();
      const guard = () => { if (!boundary.current(version) || String(boundary.account()) !== String(account)) throw fail('account_changed', 'The active account changed.'); };
      guard();
      if (actions.get(account, scope)) throw fail('operation_pending', 'Recover or clear the previous submission first. Your new draft is separate.');
      // This adapter is gated above. Validate every source before hashing.
      if (!Array.isArray(files) || !files.length || files.length > MAIN_STAGE_LIMITS.maxFiles) throw fail('invalid_attachment_source', 'Select one to five attachments.');
      const checked = files.map(file => {
        if (!(file instanceof File) || !validName(file.name)) throw fail('invalid_attachment_source', 'Use a filename without path separators or control characters.');
        const check = checkAttachment(file, 'chat', { released: true });
        if (!check.ok) throw fail('invalid_attachment_source', 'This attachment exceeds the current size or type limits.');
        return check.file;
      });
      const refs = [];
      if (composing && (!UUID.test(composing.id) || composing.refs?.length !== checked.length)) throw fail('invalid_attachment_identity', 'Invalid composing operation.');
      for (const [slot, file] of checked.entries()) { const source = await describe(file); guard();
        if (composing && !sameSource(composing.refs[slot]?.source, source)) throw fail('invalid_attachment_source', 'Attachment selection changed.');
        refs.push({ slot: composing?.refs[slot]?.slot ?? slot, source }); }
      const payload = { ...fields, stagedAttachments: refs }; validateFields(payload);
      const snapshot = { format: FORMAT, fields: payload,
        files: refs.map(({ source }) => ({ field: 'attachments', name: source.name, type: source.type, size: source.size, digest: source.sha256 })) };
      const row = actions.prepare(account, scope, { snapshot, kind: 'main_message', endpoint: MAIN_STAGED_ENDPOINT, operationId: composing?.id });
      await actions.persist(account, version);
      return { row, liveFiles: checked };
    },
  };
}
