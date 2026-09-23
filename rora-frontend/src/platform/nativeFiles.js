import { apiOrigin } from './nativeMedia.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { protectedAttachmentUrl, transferAttachment, throwIfAborted } from './attachmentTransfer.js';

const ROOT = 'shared/rora-export';
let initialized;
export async function initializeNativeFiles() {
  if (!initialized) initialized = (async () => {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    // Crash/reload recovery: this namespace contains no durable drafts or user originals.
    await Filesystem.rmdir({ directory: Directory.Cache, path: ROOT, recursive: true }).catch(() => {});
    await Filesystem.mkdir({ directory: Directory.Cache, path: ROOT, recursive: true });
  })().catch(error => { initialized = null; throw error; });
  return initialized;
}
function base64Chunk(bytes) {
  let value = '';
  for (let start = 0; start < bytes.length; start += 8192) value += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(value);
}
export async function prepareNativeAttachment(attachment, { signal, onProgress } = {}) {
  const url = protectedAttachmentUrl(attachment?.url, apiOrigin());
  if (!url) throw new Error('This attachment cannot be exported from Rora.');
  const generation = nativeSessionBoundary.capture();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  let remove = async () => {};
  let released = false;
  const unregister = nativeSessionBoundary.register(() => { abort(); void remove(); });
  try {
    await initializeNativeFiles();
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    throwIfAborted(controller.signal);
    const folder = `${ROOT}/${crypto.randomUUID()}`;
    let filePath;
    await Filesystem.mkdir({ directory: Directory.Cache, path: folder });
    remove = async () => { await Filesystem.rmdir({ directory: Directory.Cache, path: folder, recursive: true }).catch(() => {}); };
    const result = await transferAttachment({ url, name: attachment.name, signal: controller.signal, onProgress,
      sink: {
        async begin({ filename }) { filePath = `${folder}/${filename}`; await Filesystem.writeFile({ directory: Directory.Cache, path: filePath, data: '' }); },
        async append(bytes) { await Filesystem.appendFile({ directory: Directory.Cache, path: filePath, data: base64Chunk(bytes) }); },
        async finish() { return Filesystem.getUri({ directory: Directory.Cache, path: filePath }); },
        remove,
      },
    });
    if (!nativeSessionBoundary.current(generation)) throw new DOMException('Account changed', 'AbortError');
    const release = async () => { if (released) return; released = true; abort(); unregister(); signal?.removeEventListener('abort', abort); await remove(); };
    return { ...result, release, async share() {
      throwIfAborted(controller.signal);
      if (released || !nativeSessionBoundary.current(generation)) throw new DOMException('Account changed', 'AbortError');
      const { Share } = await import('@capacitor/share');
      // No internal URL or credentials are ever sent to the share target.
      await Share.share({ title: result.filename, files: [result.uri], dialogTitle: 'Export attachment' });
      return { ok: true, outcome: 'sheet_closed', filename: result.filename };
    } };
  } catch (error) {
    abort(); unregister(); signal?.removeEventListener('abort', abort); await remove(); throw error;
  }
}
