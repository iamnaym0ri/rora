// The caller has already validated the authorized JSON snapshot. This function
// never fetches a URL and never adds a credential or internal download link.
export async function saveParentData(snapshot, { native = false, loadNative, prepareCache,
  owns = () => true, signal, document: doc = globalThis.document, urls = globalThis.URL,
  newId = () => crypto.randomUUID(), defer = fn => setTimeout(fn, 0) } = {}) {
  const check = () => { if (signal?.aborted || !owns()) throw new DOMException('Export no longer available', 'AbortError'); };
  const text = JSON.stringify(snapshot, null, 2);
  if (text.length > 2_000_000) throw Error('Export too large');
  const filename = `rora-teen-data-${snapshot.generatedAt.slice(0, 10)}.json`;
  check();
  if (!native) {
    const url = urls.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = doc.createElement('a');
    try {
      a.href = url; a.download = filename; a.hidden = true; doc.body.appendChild(a); check(); a.click();
      return 'download_requested';
    } finally { a.remove(); defer(() => urls.revokeObjectURL(url)); }
  }
  await prepareCache(); check();
  const { Filesystem, Directory, Encoding, Share } = await loadNative(); check();
  const id = newId();
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid export identifier');
  const folder = `shared/rora-export/parent-${id}`, path = `${folder}/${filename}`;
  // An open system share sheet can outlive this account/view. Remove our copy
  // on cancellation as well as on completion; external saved copies remain.
  let created = false, removed = false, cleanup = null;
  const remove = () => {
    if (!created || removed) return Promise.resolve();
    if (!cleanup) cleanup = Filesystem.rmdir({ directory: Directory.Cache, path: folder, recursive: true })
      .then(() => { removed = true; }).finally(() => { cleanup = null; });
    return cleanup;
  };
  const cancel = () => { void remove().catch(() => {}); }; // final cleanup retries failures
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    await Filesystem.mkdir({ directory: Directory.Cache, path: folder }); created = true; check();
    await Filesystem.writeFile({ directory: Directory.Cache, path, data: text, encoding: Encoding.UTF8 });
    // A write that completed during cancellation may have recreated the file.
    if (cleanup) await cleanup;
    removed = false; check();
    const { uri } = await Filesystem.getUri({ directory: Directory.Cache, path }); check();
    await Share.share({ title: filename, files: [uri], dialogTitle: 'Save teen data' }); check();
    return 'sheet_closed';
  } finally {
    // Same transient namespace cleaned at app launch by initializeNativeFiles.
    // Copies deliberately saved outside Rora cannot be recalled by ending a link.
    signal?.removeEventListener('abort', cancel);
    await remove();
  }
}
