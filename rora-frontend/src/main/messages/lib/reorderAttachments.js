export function reorderAttachments(files, fromId, toId) {
  const from = files.findIndex(file => String(file.id) === String(fromId));
  const to = files.findIndex(file => String(file.id) === String(toId));
  if (from < 0 || to < 0 || from === to) return files;
  const next = [...files];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
