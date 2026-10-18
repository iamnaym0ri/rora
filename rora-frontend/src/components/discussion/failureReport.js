const token = (value, limit) => String(value || '').replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, limit);
export function failureReportPayload(row, { surface, platform, appVersion, buildId } = {}) {
  const operationId = token(row?.id || row?.operationId, 128);
  if (!operationId) throw new Error('Missing operation identity');
  const fields = row.snapshot?.fields || {};
  const edit = row.kind?.includes('edit') || row.kind === 'edit';
  const reply = Boolean(fields.parentId || fields.parentCommentId || row.parentId);
  const status = Number(row.failureStatus || 0);
  return { failure: {
    operationId, operationType: ['main_message', 'native_message'].includes(row.kind)
      ? row.snapshot?.files?.length ? 'message_attachments' : 'main_message'
      : edit ? reply ? 'reply_edit' : 'comment_edit' : reply ? 'reply_create' : 'comment_create',
    surface: token(surface || 'joined_feed.comments', 64),
    errorClass: row.state === 'unknown' ? 'uncertain' : status >= 500 ? 'server' : status >= 400 ? 'rejected' : 'network',
    outcome: row.state === 'unknown' ? 'uncertain' : 'failed',
    ...(status >= 100 && status <= 599 ? { httpStatus: status } : {}),
    ...(row.failureCode ? { errorCode: token(row.failureCode, 64) } : {}),
    attempts: Math.min(50, Math.max(0, row.attempts || 0)),
    platform: ['ios', 'android'].includes(platform) ? platform : 'web', appVersion: token(appVersion || '1.0.0', 32),
    ...(buildId ? { buildId: token(buildId, 64) } : {}),
  } };
}
