// Shared channel access contract: one request, no automatic resend. The receipt distinguishes an
// admission from a status-only response and an unknown transport outcome.
export async function resolveChannelAccess(api, { verseId, requestId, status }) {
  try {
    const { data } = await api.patch(`/verses/${verseId}/accessRequests/${requestId}`, { status });
    if (status === 'approved' && (data?.request?.status !== 'approved' || data?.grant?.status !== 'active')) {
      return { ok: false, uncertain: true, message: 'Approval could not be confirmed. Check access before trying again.' };
    }
    if (data?.request?.status !== status) return { ok: false, uncertain: true, message: 'The update could not be confirmed. Check access before trying again.' };
    return { ok: true, message: status === 'approved' ? 'Access approved. This member can enter the channel.' : 'Request denied.' };
  } catch (error) {
    const code = error?.response?.data?.code;
    const http = error?.response?.status;
    return { ok: false, uncertain: !http || http >= 500, denied: [401, 403, 404].includes(http),
      message: code === 'ACCESS_APPROVAL_UNSUPPORTED' ? 'Channel approval is not available yet. No access was granted.'
        : code === 'ACCESS_REQUEST_UNAVAILABLE' ? 'This request is no longer available. Check access to see its current state.'
          : http === 403 ? 'Only the owner can change channel access.'
            : http === 429 ? 'Too many changes at once. Wait before trying again.'
              : 'The update could not be confirmed. Check access before trying again.' };
  }
}

export async function withdrawChannelAccess(api, { verseId, channelId, userId }) {
  try {
    const { data } = await api.delete(`/verses/${verseId}/channels/${channelId}/grants/${userId}`);
    return data?.revoked === true && data?.grant?.status === 'revoked'
      ? { ok: true, message: 'Channel access withdrawn. The channel’s usual permissions apply again.' }
      : { ok: false, uncertain: true, message: 'Withdrawal could not be confirmed. Check access before trying again.' };
  } catch (error) {
    const status = error?.response?.status;
    return { ok: false, uncertain: !status || status >= 500, denied: [401, 403].includes(status),
      message: error?.response?.data?.code === 'CHANNEL_GRANT_NOT_FOUND'
        ? 'This grant is no longer active. Check access to see its current state.'
        : status === 403 ? 'Only the owner can change channel access.'
          : 'Withdrawal could not be confirmed. Check access before trying again.' };
  }
}
