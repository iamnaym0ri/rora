// The journal, multipart payload and HTTP boundary identify ONE publication.
export function createReaderWork(http, meta) {
  const form = new FormData();
  form.append('meta', JSON.stringify(meta));
  return http.post('/verses/aesthetic/posts/create', form, {
    headers: { 'Content-Type': 'multipart/form-data', 'Idempotency-Key': meta.idempotencyKey },
  });
}
