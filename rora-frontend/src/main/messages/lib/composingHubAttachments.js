import { describeHubAttachment as describeAttachment, sameHubAttachmentSource as sameAttachmentSource } from './hubProviderGif.js';
import { createHubSendAction, parseHubReliableSendReceipt, parseHubAttachmentStageReceipt, HUB_MAX_STAGE_ORDINAL } from '../../../blocks/features/channel-hub/contracts/sendRetryContract.js';

import { unusableFileCode } from '../../../platform/mediaRefusal.js';
import { hubTerminalState, hubTerminalMessage, isHubTerminalState } from '../../../blocks/features/channel-hub/runtime/send/hubTerminalRecovery.js';
const unknown = () => Error('Delivery is not confirmed. Your saved message is kept.');
const unavailable = () => Error('This message is no longer available.');
export function createComposingHubAttachments({ store, boundary, transport, uuid = () => crypto.randomUUID() }) {
  const queues = new Map();
  const flights = new Set();
  const keyFor = scope => `draft-hub-media:${scope}`;
  function context(account, scope, target) {
    const generation = boundary.capture(), key = keyFor(scope);
    const guard = () => { if (!boundary.current(generation) || String(boundary.account()) !== String(account)) throw unknown(); };
    const save = async row => { guard(); if (!store.put(account, key, row, row.action ? 'action' : 'draft') || !await store.flush()) throw unknown(); guard(); };
    const read = () => {
      const row = store.get(account, key);
      if (row && JSON.stringify(row.target) !== JSON.stringify(target)) throw unknown();
      return row;
    };
    return { key, guard, save, read };
  }
  async function check(account, scope, target) {
    const { guard, save, read } = context(account, scope, target); guard();
    const row = read();
    if (!row?.action) throw unknown();
    if (row.receipt) return { state: 'committed', receipt: row.receipt };
    if (row.stopped) return { state: row.stopped };
    const status = await transport.readReceipt(row.action); guard();
    if (status.state === 'committed') row.receipt = parseHubReliableSendReceipt(status.receipt, row.action);
    if (['committed_unavailable', 'cancelled', 'refused'].includes(status.state)) row.stopped = status.state;
    await save(row);
    return status;
  }
  async function select(account, scope, target, files) {
    const { guard, save, read } = context(account, scope, target); guard();
    let row = read();
    if (row?.action || hubTerminalState(row)) return;
    if (!row) { row = { id: uuid(), target, slots: [] }; await save(row); }
    const sources = await Promise.all(files.map(describeAttachment)); guard();
    const available = [...row.slots];
    const missing = sources.filter(source => { const index = available.findIndex(item => sameAttachmentSource(item.source, source)); if (index < 0) return true; available.splice(index, 1); return false; });
    if (row.slots.length + missing.length > HUB_MAX_STAGE_ORDINAL + 1) {
      row = { id: uuid(), target, slots: [] }; await save(row);
    }
    const selected = new Set();
    for (const [index, file] of files.entries()) {
      const source = sources[index]; guard();
      let slot = row.slots.find(item => !selected.has(item.ordinal) && sameAttachmentSource(item.source, source));
      if (!slot) {
        if (row.slots.length > HUB_MAX_STAGE_ORDINAL) throw Error('Remove these attachments and start a new message.');
        slot = { ordinal: row.slots.length, source }; row.slots.push(slot); await save(row);
      }
      selected.add(slot.ordinal);
      if (slot.refused) throw Object.assign(Error('This file cannot be sent.'), { category: slot.refused, file });
      if (!slot.receipt && !slot.attempted) {
        slot.attempted = true; await save(row);
        try { slot.receipt = await transport.stageAttachment({ actionKey: row.id, target, ordinal: slot.ordinal, file }); await save(row); }
        catch (error) { if (unusableFileCode(error?.category)) { slot.refused = error.category; row.refusal = error.category; await save(row); error.file = file; } throw error; }
      }
    }
  }
  return {
    saved(account, scope, target) {
      const { guard, read } = context(account, scope, target); guard(); return read();
    },
    async check(account, scope, target) {
      const flight = `${account}:${scope}`;
      if (flights.has(flight)) throw unknown();
      flights.add(flight);
      try { return await check(account, scope, target); } finally { flights.delete(flight); }
    },
    async dismissTerminal(account, scope, target, restoreDraft) {
      const flight = `${account}:${scope}`;
      if (flights.has(flight) || queues.has(flight)) throw unknown();
      flights.add(flight);
      try {
        const { key, guard, read } = context(account, scope, target); guard();
        const row = read(), terminal = hubTerminalState(row);
        if (!terminal) return false;
        if (terminal !== 'committed_unavailable' && row.action
          && !await restoreDraft({ text: row.action.body, replyToMessageId: row.action.replyToMessageId })) return false;
        guard();
        if (!await store.removeAndFlush(account, key)) throw Error('Could not dismiss this saved message. Try again.');
        guard(); return true;
      } finally { flights.delete(flight); }
    },
    async discardUnknown(account, scope, target, restoreDraft) {
      const flight = `${account}:${scope}`;
      if (flights.has(flight)) throw unknown();
      flights.add(flight);
      try {
        const { key, guard, read } = context(account, scope, target); guard();
        const row = read();
        if (!row?.action || row.receipt || row.held || row.stopped) return false;
        const status = await check(account, scope, target); guard();
        if (status.state !== 'unknown') return false;
        if (!await restoreDraft({ text: row.action.body, replyToMessageId: row.action.replyToMessageId })) return false;
        guard();
        if (!await store.removeAndFlush(account, key)) throw unknown();
        guard(); return true;
      } finally { flights.delete(flight); }
    },
    select(account, scope, target, files) {
      const key = `${account}:${scope}`;
      const job = (queues.get(key) || Promise.resolve()).catch(() => {}).then(() => select(account, scope, target, files));
      queues.set(key, job);
      void job.finally(() => { if (queues.get(key) === job) queues.delete(key); }).catch(() => {});
      return job;
    },
    async send(account, scope, target, { files, text, replyToMessageId }) {
      const flight = `${account}:${scope}`;
      if (flights.has(flight)) throw unknown();
      flights.add(flight);
      try {
      await this.select(account, scope, target, files);
      const { guard, save, read } = context(account, scope, target); guard();
      const row = read(), selected = new Set(), attachments = [];
      const terminal = hubTerminalState(row);
      if (terminal) throw Error(hubTerminalMessage(terminal));
      const sources = await Promise.all(files.map(describeAttachment)); guard();
      // A recovered receipt belongs to the frozen composer, never to newer text
      // or files that happen to occupy the same draft scope.
      if (row.action && (row.action.body !== text.trim() || row.action.replyToMessageId !== (replyToMessageId || null)
        || row.sentSources?.length !== sources.length || sources.some((source, index) => !sameAttachmentSource(source, row.sentSources[index])))) throw unknown();
      if (row.receipt) return parseHubReliableSendReceipt(row.receipt, row.action);
      if (row.stopped === 'committed_unavailable') throw unavailable();
      if (row.action) {
        const status = await transport.readReceipt(row.action); guard();
        if (status.state === 'committed') { row.receipt = status.receipt; await save(row); return status.receipt; }
        if (isHubTerminalState(status.state)) { row.stopped = status.state; await save(row); throw Error(hubTerminalMessage(status.state)); }
        throw unknown(); // Even absent receipt/tombstone evidence cannot authorize replay.
      } else {
        for (const file of files) {
          const source = await describeAttachment(file); guard();
          const slot = row.slots.find(item => !selected.has(item.ordinal) && sameAttachmentSource(item.source, source));
          if (!slot) throw unknown(); selected.add(slot.ordinal);
          // The existing Hub stage contract's exact replay is its recovery read.
          // Same action, ordinal and file; no replacement identity on a lost ACK.
          if (!slot.receipt) { slot.receipt = await transport.stageAttachment({ actionKey: row.id, target, ordinal: slot.ordinal, file }); await save(row); }
          const stage = parseHubAttachmentStageReceipt(slot.receipt, { actionKey: row.id, ...target, ordinal: slot.ordinal });
          attachments.push({ clientAttachmentId: stage.stageId, name: stage.attachment.name, mediaType: stage.attachment.mimeType });
        }
        row.action = createHubSendAction({ actionKey: row.id, ...target, body: text.trim(), replyToMessageId: replyToMessageId || null, attachments });
        row.sentSources = sources;
        await save(row);
      }
      guard();
      let result;
      try { result = await transport.send(row.action); }
      catch (error) {
        if (isHubTerminalState(error?.category)) { row.stopped = error.category; await save(row); throw Error(hubTerminalMessage(error.category), { cause: error }); }
        throw error;
      }
      if (result.held) { row.held = result.held; await save(row); return result; }
      row.receipt = parseHubReliableSendReceipt(result, row.action); await save(row); return row.receipt;
      } finally { flights.delete(flight); }
    },
    async consumed(account, scope) {
      const key = keyFor(scope), row = store.get(account, key);
      if (String(boundary.account()) !== String(account) || !(row?.receipt || row?.held)) throw unknown();
      if (!await store.removeAndFlush(account, key)) throw unknown();
    },
  };
}
