import { stageTransport, stageFailure, boundedStageTask } from './stageTransport.js';
import { describeAttachment, sameAttachmentSource } from '../main/messages/lib/mainAttachmentActions.js';
import { readTextPostReceipt, textPostReceipt, TEXT_POST_RECEIPT_VERSION } from './textPostReceipt.js';
import { unusableFileError } from './mediaRefusal.js';

import { COMPOSER_STAGE_VERSION, composerStageVersion, composerPostSlot, composerPostReceipt } from './composerPostReceipt.js';
export { COMPOSER_STAGE_VERSION };
export const composerStageKey = scope => `composer-stage:${scope}`;
const failed = () => Error('Attachment delivery is not confirmed. Your draft is kept.');
export const composerRecoveryError = () => Object.assign(Error('Publication is not confirmed. Your draft is kept. Check again before posting.'), { composerRecovery: true });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// PS-FUNC-WEB-497: how long after its Create was dispatched a frozen post whose every stage the server still
// reports stored and consumed by no post (composer-stage .3 `none`) is known not to have committed. Only a
// Create still in flight could consume those stages; none is after this window. Rows frozen before
// `submittedAt` existed fall back to the operation's start, with a longer window.
export const UNCOMMITTED_AFTER_MS = 10 * 60_000;
export const LEGACY_UNCOMMITTED_AFTER_MS = 30 * 60_000;

// Durable slot identities belong to a composing draft. A submission freezes
// its own exact refs in the existing surface journal before it sends anything.
export function createComposerStages({ store, boundary, http, uuid = () => crypto.randomUUID(), now = Date.now, textTimeout = 30_000 }) {
  http = stageTransport(http);
  const queues = new Map();
  const textReads = new Map();
  const mediaFlights = new Map(), progressListeners = new Map(), progressRows = new Map();
  boundary.onReset?.(() => { progressRows.clear(); progressListeners.clear(); });
  const progress = (account, scope, row, ref, loaded) => {
    const key = `${account}:${scope}`;
    const event = { operationId: row.id, slot: ref.slot, loaded: Math.max(0, Math.min(ref.source.size, loaded)), total: ref.source.size };
    if (!progressRows.has(key)) progressRows.set(key, new Map());
    progressRows.get(key).set(`${row.id}:${ref.slot}`, event);
    progressListeners.get(key)?.forEach(fn => fn(event));
  };
  function context(account, scope, target) {
    const generation = boundary.capture(), key = composerStageKey(scope);
    const guard = () => { if (!boundary.current(generation) || String(boundary.account()) !== String(account)) throw failed(); };
    const save = async row => {
      guard();
      const reserved = store.get(account, key);
      // A pick-time upload may finish after Submit has reserved its identity.
      // Preserve that durable fence and all selected slots in the late write.
      if (reserved?.posting) {
        if (reserved.id !== row.id) throw failed();
        row.posting = true;
        if (!row.submitted) row.submittedItems = reserved.submittedItems;
        if (row.submittedAt == null && reserved.submittedAt != null) row.submittedAt = reserved.submittedAt;
        row.draftSnapshot = reserved.draftSnapshot;
        row.slots = reserved.slots.map(ref => row.slots.find(item => item.slot === ref.slot) || ref);
      }
      if (!store.put(account, key, row, row.submitted || row.posting ? 'action' : 'draft') || !await store.flush()) throw failed();
      guard();
    };
    const load = () => {
      guard(); const row = store.get(account, key);
      if (row && (JSON.stringify(row.target) !== JSON.stringify(target) || !uuidPattern.test(row.id))) throw failed();
      return row;
    };
    return { key, guard, save, load };
  }
  const path = (target, id, slot) => ({
    main_post: '/rora/main/content', verse_post: '/verses/aesthetic/posts', verse_room: '/verses/chat',
  }[target.kind] + `/uploads/${id}/${slot}`);
  const paramsFor = target => target.kind === 'main_post' ? {} : { verseType: target.verseType, verseId: target.verseId };
  const definiteRefusal = row => {
    const outcome = row?.receipt?.data?.postState;
    if (['removed', 'unavailable'].includes(outcome)) return { state: 'media_refused',
      postState: outcome, receipt: row.receipt, operationId: row.id, receiptUnavailable: true };
    if (row?.createRefused && !row.receipt) return { state: 'media_refused', operationId: row.id, receiptUnavailable: true };
    // A rejected upload permits editing only before Create was dispatched.
    // An arbitrary 4xx, or a refusal of an unused slot, says nothing about it.
    if (!row || row.submitted) return null;
    const selected = row.posting ? row.submittedItems || [] : row.slots;
    const refused = selected.map(item => row.slots.find(ref => ref.slot === item.slot))
      .find(ref => unusableFileError({ response: ref?.refused }));
    return refused ? { state: row.posting ? 'media_refused' : 'upload_refused', operationId: row.id,
      fileRefusal: refused.refused.data.code, receiptUnavailable: true } : null;
  };
  async function inspectFrozen(account, scope, target) {
    const { guard, load, save } = context(account, scope, target), row = load();
    const refusal = definiteRefusal(row);
    if (refusal) return refusal;
    if (row?.posting && !row.submitted) return { state: 'unknown', receiptUnavailable: true, operationId: row.id };
    if (!row?.submitted) {
      if (!row?.slots.some(ref => ref.attempted)) return { state: 'none' };
      let ready = true, retry = true;
      for (const ref of row.slots.filter(item => item.attempted)) {
        const route = path(target, row.id, ref.slot);
        try {
          const { data } = await http.post(`${route}/status`, { source: ref.source },
            { params: paramsFor(target), timeout: 30000, headers: { 'Cache-Control': 'no-store' } });
          guard();
          const stored = composerStageVersion(data?.contract) && data.state === 'stored'
            && (!data.consumer || data.consumer.state === 'none') && data.media?.slot === ref.slot && sameAttachmentSource(data.media?.source, ref.source)
            && Date.parse(data.expiresAt) > now();
          ready &&= stored;
          retry &&= stored || composerStageVersion(data?.contract) && data.state === 'absent' && !http.stageInFlight(route);
        } catch { guard(); ready = false; retry = false; }
      }
      return { state: ready ? 'upload_stored' : retry ? 'upload_absent' : 'upload_unknown', operationId: row.id };
    }
    if (!['verse_post', 'main_post'].includes(target.kind)) throw failed();
    if (row.textOnly) {
      if (row.receipt) return { ...textPostReceipt(row.receipt, row, account, { creation: true }),
        operationId: row.id, draftSnapshot: row.draftSnapshot };
      const key = `${boundary.capture()}:${account}:${scope}:${row.id}`;
      if (!textReads.has(key)) {
        const read = readTextPostReceipt(http, row, account, textTimeout).finally(() => textReads.delete(key));
        textReads.set(key, read);
      }
      const result = await textReads.get(key); guard();
      // A late response must not overwrite or retire a newer local operation.
      const current = load();
      if (!current?.textOnly || current.id !== row.id || JSON.stringify(current.fields) !== JSON.stringify(row.fields)) throw failed();
      if (result.state === 'published') {
        row.receipt = result.receipt; row.personaId = result.personaId; await save(row);
      }
      return result;
    }
    if (row.receipt?.data?.postId) return { state: 'published', receipt: row.receipt,
      operationId: row.id, draftSnapshot: row.draftSnapshot };
    // Migrate old freezes to non-evictable recovery rows before any read.
    await save(row);
    const items = row.submittedItems || row.slots.map(({ slot, source }) => ({ slot, source }));
    const states = [];
    for (const item of items) {
      try {
        const result = (await http.post(`${path(target, row.id, item.slot)}/status`, { source: item.source },
          { params: paramsFor(target), timeout: 30000, headers: { 'Cache-Control': 'no-store' } })).data;
        guard();
        states.push(composerPostSlot(result, item, now()));
      } catch {
        guard();
        // A 410 has no contract version. An older server can return it for a
        // consumed stage; it must not erase a dispatched request after reload.
        states.push({ state: 'unknown' });
      }
    }
    guard();
    const result = composerPostReceipt(states);
    const current = load();
    if (current?.id !== row.id || JSON.stringify(current.submittedItems) !== JSON.stringify(row.submittedItems)) throw failed();
    if (current.receipt) {
      // A late parallel read cannot overwrite a terminal removal or a receipt
      // already saved by Create. Conflicting coordinates remain fenced.
      if (result.receipt && String(current.receipt.data.postId) !== String(result.receipt.data.postId)) {
        return { state: 'published', receiptUnavailable: true, operationId: row.id };
      }
      if (!result.receipt || current.receipt.data.postState !== 'posted'
        || result.receipt.data.postState === 'posted') {
        return { state: 'published', receipt: current.receipt, operationId: row.id, draftSnapshot: row.draftSnapshot };
      }
    }
    if (result.receipt) { row.receipt = result.receipt; await save(row); }
    if (result.state === 'stored' && result.unconsumed && !current.receipt && createDidNotCommit(account, scope, current)) {
      // PS-FUNC-WEB-497: the server says no post consumed any of these stages, long after the Create was
      // dispatched. It did not commit. Release the fence and keep the draft, so an earlier attempt that never
      // posted cannot block the composer (it never expires on its own: past 24 h the stages read unknown).
      if (!await store.removeAndFlush(account, composerStageKey(scope))) throw failed(); guard();
      return { state: 'not_published', operationId: row.id, draftSnapshot: row.draftSnapshot };
    }
    return { ...result, operationId: row.id, items, draftSnapshot: row.draftSnapshot };
  }
  function createDidNotCommit(account, scope, row) {
    if (mediaFlights.has(`${account}:${scope}:${row.id}`)) return false;
    const since = Number.isFinite(row.submittedAt) ? row.submittedAt : row.at;
    const window = Number.isFinite(row.submittedAt) ? UNCOMMITTED_AFTER_MS : LEGACY_UNCOMMITTED_AFTER_MS;
    return Number.isFinite(since) && now() - since >= window;
  }
  async function ensure(account, scope, target, files, { retry = false, intentId } = {}) {
    const { guard, save, load } = context(account, scope, target);
    const max = target.kind === 'verse_room' ? 1 : 6;
    if (!['main_post', 'verse_post', 'verse_room'].includes(target.kind) || files.length > max) throw failed();
    let row = load();
    if (row?.posting && !row.submitted && row.id !== intentId) throw composerRecoveryError();
    if (row?.submitted) {
      const result = await inspectFrozen(account, scope, target);
      if (result.state === 'published') return { ...result, recovered: true };
      if (result.state === 'expired') {
        if (!await store.removeAndFlush(account, composerStageKey(scope))) throw failed(); guard(); row = null;
      } else if (result.state === 'not_published') {
        row = null; // the fence is already released; this selection starts a new operation
      } else if (result.state === 'stored') {
        const sources = await Promise.all(files.map(describeAttachment)); guard();
        // A late Create can still race this read. Only the SAME slots can be
        // retried: the server's consuming-parent constraint resolves that race.
        if (sources.length !== result.items.length || sources.some((source, i) => !sameAttachmentSource(source, result.items[i].source))) {
          throw Object.assign(composerRecoveryError(), { message: 'The earlier post was not confirmed. Reselect the same files to retry it, or check again.' });
        }
        return { operationId: row.id, items: result.items };
      } else throw composerRecoveryError();
    }
    if (!files.length) return null;
    const sources = await Promise.all(files.map(describeAttachment)); guard();
    if (!row) row = { id: uuid(), target, slots: [], at: now() };
    const available = [...row.slots];
    const missing = sources.filter(source => {
      const i = available.findIndex(ref => sameAttachmentSource(source, ref.source));
      if (i < 0) return true; available.splice(i, 1); return false;
    });
    // Changed bytes get a fresh slot, or a new operation after exhaustion.
    if (row.slots.length + missing.length > max || now() - row.at >= 86400000) row = { id: uuid(), target, slots: [], at: now() };
    const selected = new Set(), items = [];
    for (const [index, source] of sources.entries()) {
      let ref = row.slots.find(item => !selected.has(item.slot) && sameAttachmentSource(item.source, source));
      if (!ref) { ref = { slot: row.slots.length, source }; row.slots.push(ref); await save(row); }
      selected.add(ref.slot); items.push({ slot: ref.slot, source });
      if (ref.refused) throw Object.assign(failed(), { response: ref.refused });
      const route = path(target, row.id, ref.slot);
      const params = paramsFor(target);
      try {
        // A timeout, untyped 404, published slot or unknown response cannot
        // authorize a second upload. Only an explicit typed absence can.
        let result = (await http.post(`${route}/status`, { source }, { params, timeout: 30000, headers: { 'Cache-Control': 'no-store' } })).data;
        guard();
        if (composerStageVersion(result?.contract) && result.state === 'absent') {
          if (http.stageInFlight(route) || ref.attempted && !retry) throw stageFailure(!http.stageInFlight(route));
          ref.attempted = true; await save(row);
          const form = new FormData(); form.append('source', JSON.stringify(source)); form.append('file', files[index], source.name);
          result = (await http.post(route, form, { params, timeout: 240000, roraStageContract: COMPOSER_STAGE_VERSION,
            onUploadProgress: event => {
              try { guard(); } catch { return; }
              // Multipart framing is not image bytes. Use the transport's real
              // fraction against this exact file size, never elapsed time.
              if (event.total > 0) progress(account, scope, row, ref, ref.source.size * event.loaded / event.total);
            } })).data; guard();
        }
        if (!composerStageVersion(result?.contract) || result.state !== 'stored' || result.consumer && result.consumer.state !== 'none' || result.media?.slot !== ref.slot
          || !sameAttachmentSource(result.media?.source, source) || !(Date.parse(result.expiresAt) > now())) throw failed();
        ref.stored = true; await save(row);
        progress(account, scope, row, ref, ref.source.size);
      } catch (error) {
        guard();
        if ([400, 403, 409, 410, 413, 415, 422].includes(error?.response?.status)) {
          ref.refused = { status: error.response.status, data: { code: error.response.data?.code } }; await save(row);
        }
        throw error;
      }
    }
    return { operationId: row.id, items };
  }
  const select = (account, scope, target, files, options) => {
    const key = `${account}:${scope}`, previous = queues.get(key) || Promise.resolve();
    const intent = queues.has(key) ? { ...options, retry: false } : options;
    const next = previous.catch(() => {}).then(() => ensure(account, scope, target, files, intent));
    queues.set(key, next);
    void next.finally(() => { if (queues.get(key) === next) queues.delete(key); }).catch(() => {});
    return next;
  };
  const api = {
    select,
    reconcile: inspectFrozen,
    subscribeProgress(account, scope, fn) {
      const key = `${account}:${scope}`;
      if (!progressListeners.has(key)) progressListeners.set(key, new Set());
      progressListeners.get(key).add(fn);
      progressRows.get(key)?.forEach(fn);
      return () => { progressListeners.get(key)?.delete(fn); };
    },
    async postMedia(account, scope, target, intentId, files, originalForm, endpoint, config, draftSnapshot) {
      const { guard, load, save } = context(account, scope, target);
      let row = load();
      if (!intentId || row?.id !== intentId || !row.posting || row.textOnly) throw composerRecoveryError();
      if (row.receipt) return { state: 'published', operationId: row.id, draftSnapshot: row.draftSnapshot, receipt: row.receipt };
      if (row.createRefused) throw Object.assign(composerRecoveryError(), { postingRefused: true });
      if (row.submitted) {
        const checked = await inspectFrozen(account, scope, target); guard();
        if (checked.state === 'published') return checked;
        // An expired or unknown operation never gets fresh slots or a new key.
        if (checked.state !== 'stored' || !row.fields) throw composerRecoveryError();
      }
      const refs = await select(account, scope, target, files, { retry: true, intentId }); guard();
      if (refs.recovered) return refs;
      row = load();
      if (row?.id !== intentId) throw composerRecoveryError();
      if (!row.fields) {
        const meta = JSON.parse(originalForm.get('meta'));
        const items = refs.items.map((item, index) => ({ ...item, alt: meta.mediaMeta?.[index]?.alt || '', isCover: index === (meta.coverIndex || 0) }));
        const frozen = new FormData();
        for (const [name, value] of originalForm) if (name !== 'media') frozen.append(name, value);
        frozen.set('meta', JSON.stringify({ ...meta, stagedMedia: { operationId: refs.operationId, items } }));
        if ([...frozen.values()].some(value => typeof value !== 'string')) throw failed();
        row = { ...row, submitted: true, submittedItems: items, fields: [...frozen.entries()], endpoint, draftSnapshot };
        await save(row); guard();
      }
      if (row.endpoint !== endpoint) throw composerRecoveryError();
      const key = `${account}:${scope}:${intentId}`;
      if (mediaFlights.has(key)) throw composerRecoveryError();
      const frozen = new FormData(); row.fields.forEach(([name, value]) => frozen.append(name, value));
      mediaFlights.set(key, true);
      let started = false;
      try {
        const response = await boundedStageTask(async options => {
          guard(); started = true;
          try { return await http.post(endpoint, frozen, { ...config, ...options, roraLocalPostOutcome: true,
            headers: { ...config?.headers, 'Idempotency-Key': intentId } }); }
          finally { mediaFlights.delete(key); }
        }, { timeout: textTimeout, signal: config?.signal });
        guard();
        const postId = response?.data?.post?.id || response?.data?.postId || response?.data?.id;
        if (!postId) throw composerRecoveryError();
        // Axios config/request objects can contain credentials and cycles.
        // Keep only the canonical coordinate, never transport credentials,
        // signed media links, or the fetched post's content in this journal.
        const receipt = { data: { postId } };
        const current = load();
        if (current?.id !== intentId) throw composerRecoveryError();
        row = { ...current, receipt }; await save(row); guard();
        return { state: 'published', operationId: intentId, draftSnapshot: row.draftSnapshot, receipt };
      } catch (error) {
        guard();
        if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') {
          row = { ...load(), createRefused: true }; await save(row);
          throw Object.assign(error, { postingRefused: true });
        }
        const checked = await inspectFrozen(account, scope, target).catch(() => ({ state: 'unknown' })); guard();
        if (checked.state === 'published') return checked;
        throw composerRecoveryError();
      } finally { if (!started) mediaFlights.delete(key); }
    },
    async reserveMedia(account, scope, target, files, draftSnapshot) {
      const { guard, load, save } = context(account, scope, target);
      const sources = await Promise.all(files.map(describeAttachment)); guard();
      let row = load();
      if (definiteRefusal(row)?.state === 'media_refused') throw Object.assign(composerRecoveryError(), { postingRefused: true });
      if (row?.posting && row.fields && row.submittedItems?.length === sources.length
        && row.submittedItems.every((item, i) => sameAttachmentSource(item.source, sources[i]))) {
        return { operationId: row.id, items: row.submittedItems, fields: row.fields, resumed: true };
      }
      if (row?.submitted || row?.posting) throw composerRecoveryError();
      if (target.kind !== 'verse_post' || !files.length || files.length > 6) throw failed();
      const available = [...(row?.slots || [])];
      const missing = sources.filter(source => {
        const i = available.findIndex(ref => sameAttachmentSource(source, ref.source));
        if (i < 0) return true;
        available.splice(i, 1); return false;
      });
      if (!row || row.slots.length + missing.length > 6 || now() - row.at >= 86400000) {
        row = { id: uuid(), target, slots: [], at: now() };
      }
      const selected = new Set();
      const items = sources.map(source => {
        let ref = row.slots.find(item => !selected.has(item.slot) && sameAttachmentSource(item.source, source));
        if (!ref) { ref = { slot: row.slots.length, source }; row.slots.push(ref); }
        selected.add(ref.slot); return { slot: ref.slot, source };
      });
      row.posting = true; row.submittedItems = items; row.draftSnapshot = draftSnapshot;
      await save(row); guard();
      return { operationId: row.id, items };
    },
    async postText(account, scope, target, endpoint, form, config, draftSnapshot, onFrozen) {
      // Freeze once before transport. Every later attempt is a bounded status
      // read, including after process restart; it never dispatches another POST.
      const key = `${account}:${scope}`;
      if (queues.has(key)) await queues.get(key).catch(() => {});
      const { guard, load, save } = context(account, scope, target);
      const pending = (async () => {
        const existing = load();
        if (existing?.submitted || existing?.posting) {
          const result = await inspectFrozen(account, scope, target);
          if (result.receipt) return { ...result.receipt, composerOperationId: existing.id,
            composerDraftSnapshot: existing.draftSnapshot, data: { ...result.receipt.data, composerRecovered: true } };
          throw composerRecoveryError();
        }
        if (target.kind !== 'verse_post' || [...form.values()].some(value => typeof value !== 'string')) throw failed();
        const row = { id: uuid(), target, slots: [], submittedItems: [], submitted: true,
          textOnly: true, textReceiptVersion: TEXT_POST_RECEIPT_VERSION,
          at: now(), draftSnapshot, endpoint, fields: [...form.entries()] };
        await save(row); guard();
        onFrozen?.(row.id);
        guard();
        const frozen = new FormData(); row.fields.forEach(([name, value]) => frozen.append(name, value));
        let response;
        try { response = await boundedStageTask(options => http.post(endpoint, frozen, { ...config, ...options,
          headers: { ...config?.headers, 'Idempotency-Key': row.id } }), { timeout: textTimeout, signal: config?.signal }); }
        catch (error) {
          guard();
          if (textPostReceipt(error?.response, row, account, { creation: true }).state === 'text_refused') throw error;
          throw composerRecoveryError();
        }
        guard();
        const result = textPostReceipt(response, row, account, { creation: true });
        if (result.state !== 'published') throw composerRecoveryError();
        row.receipt = result.receipt; row.personaId = result.personaId;
        await save(row); guard();
        return { ...row.receipt, composerOperationId: row.id, composerDraftSnapshot: row.draftSnapshot };
      })();
      queues.set(key, pending);
      try { return await pending; }
      finally { if (queues.get(key) === pending) queues.delete(key); }
    },
    async removeUnsubmitted(account, scope, target, isCurrent = () => true) {
      const pending = queues.get(`${account}:${scope}`);
      await pending?.catch(() => {});
      // Removing every file retires only a composing row. A concurrent new
      // selection or an uncertain Create keeps its existing recovery fence.
      const next = queues.get(`${account}:${scope}`);
      if (next && next !== pending || !isCurrent()) return;
      const { load, key, guard } = context(account, scope, target);
      const row = load();
      if (row && !row.submitted && !row.posting) {
        if (!await store.removeAndFlush(account, key)) throw failed();
        guard();
      }
    },
    async freeze(account, scope, target, id, items, draftSnapshot) {
      const { load, save } = context(account, scope, target); const row = load();
      if (!row || row.id !== id) throw failed();
      const frozen = row.submittedItems || row.slots;
      if (row.submitted && (!items || items.length !== frozen.length
        || items.some((item, i) => item.slot !== frozen[i].slot || !sameAttachmentSource(item.source, frozen[i].source)))) throw failed();
      row.submittedItems = items || row.slots.map(({ slot, source }) => ({ slot, source }));
      if (!row.submitted) row.draftSnapshot = draftSnapshot;
      row.submitted = true; row.submittedAt = now(); await save(row);
    },
    async separate(account, scope, target, expectedId) {
      // An explicit user choice, not a retry. Preserve the uncertain original
      // before retiring its fence. No request is resent and no stage is reused.
      const { guard, load, key } = context(account, scope, target);
      await queues.get(`${account}:${scope}`)?.catch(() => {}); guard();
      const row = load();
      if (row?.textOnly && !row.receipt) throw composerRecoveryError();
      if (!expectedId || row?.id !== expectedId || !row.submitted) throw composerRecoveryError();
      const result = await inspectFrozen(account, scope, target); guard();
      if (result.receipt) return { ...result, state: 'published' };
      if (result.state === 'published') return result;
      if (result.state === 'not_published') return { state: 'separate' }; // already released; nothing to keep
      if (!store.put(account, `${key}:unconfirmed:${row.id}`, { ...row, separated: true }, 'action')
        || !await store.flush()) throw failed();
      guard();
      if (!await store.removeAndFlush(account, key)) throw failed(); guard();
      return { state: 'separate' };
    },
    async refused(account, scope, target, id) {
      const { load, save } = context(account, scope, target); const row = load();
      if (!row || row.id !== id) throw failed();
      row.submitted = false; await save(row);
    },
    async editRefusedMedia(account, scope, target, expectedId) {
      const { load, key, guard } = context(account, scope, target);
      await queues.get(`${account}:${scope}`)?.catch(() => {}); guard();
      const row = load(), refusal = definiteRefusal(row);
      if (row?.id !== expectedId || refusal?.state !== 'media_refused'
        || mediaFlights.has(`${account}:${scope}:${expectedId}`)) throw composerRecoveryError();
      if (refusal.fileRefusal) {
        // Keep rejected fingerprints: picking the same file cannot upload it
        // again. The author can remove/replace it using the normal controls.
        const editable = { ...row, posting: false };
        delete editable.submittedItems; delete editable.draftSnapshot;
        if (!store.put(account, key, editable, 'draft') || !await store.flush()) throw failed();
        guard();
      } else await api.consumed(account, scope, target, expectedId);
      return { operationId: expectedId };
    },
    async consumed(account, scope, target, id) {
      const { key, load, guard } = context(account, scope, target); const row = load();
      if (row?.id !== id) throw failed();
      if (!await store.removeAndFlush(account, key)) throw failed(); guard();
      const cached = progressRows.get(`${account}:${scope}`);
      if (cached) {
        for (const [entry, value] of cached) if (value.operationId === id) cached.delete(entry);
        if (!cached.size) progressRows.delete(`${account}:${scope}`);
      }
    },
  };
  return api;
}
