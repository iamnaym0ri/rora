import { describeAttachment, sameAttachmentSource } from '../../../main/messages/lib/mainAttachmentActions.js';
import { reconcileShowcaseSave } from './showcaseOperations.js';
import { stageShowcaseDraftImage, reconcileShowcaseDraftImage, showcaseImageUnresolved } from './showcaseDraftRecovery.js';
import { retainPublishedPost } from '../../../platform/publishedPostRecovery.js';

const unknown = () => Error('Posting is not confirmed. Your draft and original request are kept.');
const refused = () => Object.assign(unknown(), { postingRefused: true });
const guard = live => { if (!live()) throw unknown(); };
async function save(store, account, key, row, live) {
  guard(live);
  if (!store.put(account, key, row, 'mutation') || !await store.flush()) throw unknown();
  guard(live);
}

export function showcasePostFields(draft) {
  const limits = { title: 200, statement: 1200, medium: 120, year: 20, series: 120, credits: 500,
    client: 120, location: 120, dimensions: 120, processNote: 1200 };
  const fields = Object.fromEntries(Object.entries(limits).map(([key, max]) => [key, String(draft[key] || '').trim().slice(0, max)]));
  const order = String(draft.displayOrder || '').trim();
  return { ...fields, resourceIds: draft.resourceIds.slice(0, 50),
    displayOrder: order !== '' && Number.isFinite(Number(order)) ? Number(order) : null,
    coverResourceId: draft.coverResourceId || null };
}

export async function prepareShowcasePosting({ store, account, key, live, file }) {
  guard(live);
  const row = store.get(account, key);
  if (!row || row.discardAttempt) throw unknown();
  if (row.posting) return row.posting;
  const source = file ? await describeAttachment(file) : null; guard(live);
  if (row !== store.get(account, key) && JSON.stringify(row) !== JSON.stringify(store.get(account, key))) throw unknown();
  const posting = { id: row.attempt?.request?.idempotencyKey || row.attemptId, uploadId: row.uploadId,
    draftSnapshot: JSON.stringify(row.draft), fileSource: source,
    fields: showcasePostFields(row.draft), visibility: row.draft.visibility };
  if (!posting.id || !posting.fields.title) throw unknown();
  await save(store, account, key, { ...row, posting }, live);
  return posting;
}

// This operation owns its durable draft after the editor unmounts. No React
// setter, route transition, regenerated key or blind retry is part of delivery.
export async function submitShowcasePosting({ store, account, key, live, posting, file, actions, progress, verseId, personaId }) {
  const read = () => {
    guard(live); const row = store.get(account, key);
    if (row?.posting?.id !== posting.id || JSON.stringify(row.posting) !== JSON.stringify(posting)) throw unknown();
    return row;
  };
  const settle = async result => {
    const row = read();
    if (!result?.work?.id) throw unknown();
    const confirmed = { ...row, attempt: { ...row.attempt, result: { work: { id: result.work.id } } } };
    await save(store, account, key, confirmed, live);
    await retainPublishedPost(store, account, { kind: 'showcase', scope: key.replace(/^draft:/, ''),
      id: posting.id, postId: String(result.work.id), verseId: verseId || key.split(':')[3], personaId,
      draftSnapshot: posting.draftSnapshot, fileName: posting.fileSource?.name }, live);
    const current = read();
    // Another editor's newer text is never discarded by a late receipt.
    if (JSON.stringify(current.draft) === posting.draftSnapshot) {
      if (!await store.removeAndFlush(account, key)) throw unknown(); guard(live);
    }
    return result;
  };
  let row = read();
  if (row.attempt?.refused) throw refused();
  if (row.fileRefusal) throw Object.assign(unknown(), { response: { status: 400, data: { code: row.fileRefusal } } });
  if (row.attempt) {
    let checked;
    try { checked = await reconcileShowcaseSave({ ...actions, mayReplay: async () => live() && await store.flush() && live() }, row.attempt); }
    catch (error) {
      // The explicit same-key replay may be the first response we receive.
      // Persist its definite refusal just as for the original Create.
      if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') {
        row = read(); await save(store, account, key, { ...row, attempt: { ...row.attempt, refused: true } }, live);
        throw refused();
      }
      throw error;
    }
    guard(live);
    if (!checked.confirmed) throw unknown();
    return settle(checked.result);
  }
  if (showcaseImageUnresolved(row) || row.uploadAttempt) {
    await reconcileShowcaseDraftImage({ store, account, key, live, readUpload: actions.readUpload });
    row = read();
    if (showcaseImageUnresolved(row) || ['bound', 'retired', 'cleanup_pending'].includes(row.uploadState)) throw unknown();
  }
  let media = row.stagedMedia;
  if (!media && posting.fileSource) {
    if (!file || !sameAttachmentSource(await describeAttachment(file), posting.fileSource)) throw unknown();
    guard(live);
    media = await stageShowcaseDraftImage({ store, account, key, live, file, uploadId: posting.uploadId,
      stageMedia: (bytes, id) => actions.stageMedia(bytes, id, { onUploadProgress: event => {
        if (live() && event.total > 0) progress(90 * event.loaded / event.total);
      } }) });
  }
  row = read();
  const coverResourceId = media?.resourceId || posting.fields.coverResourceId;
  if (!coverResourceId) throw unknown();
  progress(90);
  const attempt = { kind: 'create', request: { showcase: { ...posting.fields, coverResourceId }, visibility: posting.visibility, idempotencyKey: posting.id } };
  await save(store, account, key, { ...row, attempt }, live);
  try {
    const result = await actions.createWork(attempt.request); guard(live);
    return await settle(result);
  } catch (error) {
    guard(live);
    if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') {
      row = read(); await save(store, account, key, { ...row, attempt: { ...attempt, refused: true } }, live);
      throw refused();
    }
    // Read-only after ambiguous transport. Only the user's next Try again may
    // exercise the server's explicit keyed replay capability.
    const checked = await reconcileShowcaseSave({ ...actions, mayReplay: async () => false }, read().attempt).catch(() => null);
    guard(live);
    if (checked?.confirmed) return settle(checked.result);
    throw unknown();
  }
}
