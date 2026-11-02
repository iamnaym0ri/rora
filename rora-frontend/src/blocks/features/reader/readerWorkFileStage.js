import { stageTransport, stageFailure } from '../../../platform/stageTransport.js';
import { describeAttachment, sameAttachmentSource } from '../../../main/messages/lib/mainAttachmentActions.js';
import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';

export const READER_FILE_CONTRACT = 'reader-work-file-stage-2026-11-01.2';
const unknown = () => Error('The file could not be saved. Your draft is kept. Try again.');
const reselect = () => Object.assign(Error('Add the file again. Your draft is kept.'), { fileRefusal: 'file_unavailable' });
export function readerFileFailure(error) {
  if (unusableFileError(error)) return { code: error.response.data.code, message: unusableFileMessage(error.response.data.code) };
  if (error?.fileRefusal) return { code: error.fileRefusal, message: error.message };
  const { status, data } = error?.response || {};
  if ((status === 409 && ['READER_WORK_FILE_REFUSED', 'READER_WORK_FILE_UNAVAILABLE', 'READER_WORK_FILE_STAGE_USED', 'STAGE_KEY_REUSED'].includes(data?.code))
    || (status === 410 && data?.code === 'UPLOAD_EXPIRED')
    || ([413, 415, 422].includes(status) && ['FILE_TOO_LARGE', 'UNSUPPORTED_MIME', 'FILE_REQUIRED'].includes(data?.code))) {
    return { code: data.code, message: "This file can't be used. Remove it or add another file." };
  }
  return null;
}

// The draft owns the operation id and byte descriptor. Persist it before any
// request; read authority/state before a replay. Nothing here presents a check.
export function createReaderWorkFileStages({ http, verseId, persist, guard = () => {}, now = Date.now }) {
  http = stageTransport(http);
  const flights = new Map();
  const route = row => `/verses/${encodeURIComponent(verseId)}/reader/work-files/${encodeURIComponent(row.operationId)}`;
  const keep = async row => { guard(); await persist(row); guard(); return row; };
  function answer(row, data) {
    guard();
    if (data?.ok !== true || data.contract !== READER_FILE_CONTRACT || data.operationId !== row.operationId) throw unknown();
    return { ...row, ...data };
  }
  const inspect = async row => keep(answer(row, (await http.get(route(row), { timeout: 30000, headers: { 'Cache-Control': 'no-store' } })).data));
  function usable(row) {
    if (row.state === 'consumed' && row.workId) return row;
    if (row.state === 'expired' || row.state === 'discarded' || row.review === 'refused') throw reselect();
    if (row.state !== 'staged' || !['pending', 'clear'].includes(row.review) || !row.file?.resourceId) throw unknown();
    if (!(Date.parse(row.expiresAt) > now())) throw reselect();
    return row;
  }
  async function prepareOnce(initial, file, { retry = false } = {}) {
    let row = initial;
    if (!row?.operationId) throw unknown();
    if (file) {
      const source = await describeAttachment(file); guard();
      if (row.source && !sameAttachmentSource(row.source, source)) throw reselect();
      row = { ...row, source };
    }
    await keep(row);
    row = await inspect(row);
    if (row.state === 'absent') {
      if (http.stageInFlight(route(row)) || row.uploadAttempted && !retry) throw stageFailure(!http.stageInFlight(route(row)));
      if (!file || !row.source) throw Error('Reselect the same file to finish saving it. Your draft is kept.');
      // Only a proven absence with no active upload permits staging. An explicit
      // retry retains the same identity and bytes; in_flight is never absence.
      row = await keep({ ...row, uploadAttempted: true });
      const body = new FormData(); body.append('file', file, row.source.name);
      body.append('title', row.source.name.slice(0, 200));
      row = await keep(answer(row, (await http.post(route(row), body, { timeout: 240000, roraStageContract: READER_FILE_CONTRACT })).data));
    }
    return usable(row);
  }
  function prepare(row, file, options) {
    if (flights.has(row?.operationId)) return flights.get(row.operationId);
    const task = prepareOnce(row, file, options); flights.set(row?.operationId, task);
    void task.finally(() => { if (flights.get(row?.operationId) === task) flights.delete(row?.operationId); }).catch(() => {});
    return task;
  }
  async function discard(row) {
    await flights.get(row.operationId)?.catch(() => {}); guard();
    const status = await inspect(row);
    if (status.state === 'consumed') return status; // never DELETE a work's file
    if (status.state === 'absent') return status;
    const result = answer(row, (await http.delete(route(row), { timeout: 30000 })).data);
    await keep(result);
    if (result.state === 'discarded' && result.cleanupStatus === 'complete') return result;
    // Keep the draft/id on an in-flight upload or incomplete byte cleanup.
    throw Error('The file could not be removed yet. Your draft is kept. Try again.');
  }
  return { prepare, inspect, usable, discard };
}

// Only the documented no-write pending response permits another PATCH.
// The exact payload/key stays captured by send. Unknown PATCH outcomes stop.
export async function saveReaderEditWithFile({ send, stage, stages, guard = () => {}, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 12 }) {
  try { return await send(); }
  catch (error) {
    if (error?.response?.status !== 409 || error.response.data?.code !== 'READER_WORK_FILE_PENDING' || !stage) throw error;
  }
  for (let attempt = 0; attempt < attempts; attempt++) {
    await wait(2000); guard();
    let status;
    try { status = await stages.inspect(stage); }
    catch (error) {
      if (!error?.response || error.response.status >= 500) continue;
      throw error;
    }
    stages.usable(status);
    if (status.state === 'consumed') throw unknown();
    if (status.review !== 'clear') continue;
    guard();
    return send();
  }
  throw Error('Changes could not be saved yet. Your edits are kept. Try again.');
}
