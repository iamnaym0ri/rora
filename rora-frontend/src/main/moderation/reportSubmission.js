import { REPORT_SUBJECT_TYPES, findReportReason } from './reportCatalog.js';

const positiveId = value => /^\d+$/.test(String(value || '')) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const statuses = new Set(['open', 'under_review', 'resolved_action', 'resolved_no_action', 'escalated']);

// Recipe works use rora_posts; their discussions use rora_comments. Packet IDs,
// Verse IDs and native chat-message IDs are never substitutes for either.
export function postReportSubject(packet, viewerId) {
  const id = packet?.content?.contentId;
  const owner = packet?.meta?.authorUserId ?? packet?.content?.authorUserId;
  if (!positiveId(id) || (owner && String(owner) === String(viewerId))) return null;
  const verseType = packet?.content?.verseType || packet?.verse?.verseKey || null;
  return { subjectType: REPORT_SUBJECT_TYPES.POST, subjectId: String(id),
    originArchitecture: packet?.verse || verseType ? 'verse' : 'main', verseType,
    // subaccount_id identifies the REPORTER. Never pass the post author's persona.
    userId: owner || null, username: packet?.content?.authorUsername || null };
}

export function commentReportSubject(row, { verseType = null, verseOwned = false, viewerId } = {}) {
  if (!positiveId(row?.id) || row.pending || row.canManage === true
    || (row.userId && String(row.userId) === String(viewerId))) return null;
  return { subjectType: REPORT_SUBJECT_TYPES.COMMENT, subjectId: String(row.id),
    originArchitecture: verseOwned || verseType ? 'verse' : 'main', verseType,
    userId: row.userId || null, displayName: row.author?.displayName || row.username || null };
}

export async function submitContentReport(client, subject, reasonCode, details) {
  if (!Object.values(REPORT_SUBJECT_TYPES).includes(subject?.subjectType) || !String(subject?.subjectId || '').trim()) {
    throw new Error("There's nothing to report here.");
  }
  const text = String(details || '').trim();
  if (!findReportReason(reasonCode) || text.length > 2000 || (reasonCode === 'other' && text.length < 4)) {
    throw new Error('Choose a reason and add the required details.');
  }
  const hasCall = subject.callSessionId != null;
  if (hasCall && !positiveId(subject.callSessionId)) throw new Error('Invalid call reference.');
  try {
    const response = await client.post('/rora/main/moderation/report', {
      subject_type: subject.subjectType, subject_id: String(subject.subjectId),
      origin_architecture: subject.originArchitecture || 'main', verse_type: subject.verseType || null,
      reason_code: reasonCode, details: text || null, subaccount_id: subject.subaccountId || null,
      ...(hasCall ? { call_session_id: String(subject.callSessionId) } : {}),
    });
    const data = response?.data;
    const hasReceipt = typeof data?.reportId === 'string' ? Boolean(data.reportId.trim()) : positiveId(data?.reportId);
    if (response?.status !== 201 || !hasReceipt || !statuses.has(data?.status)) {
      throw new Error('The report outcome could not be confirmed. Your details are kept.');
    }
    // callContext describes optional enrichment, never whether the report was
    // filed. A receipt remains sent even when details could not be attached.
    return { action: 'reported', reportId: data.reportId };
  } catch (error) {
    // This exact duplicate response is the existing server contract. A generic
    // conflict (or an unrecognized success body) cannot establish persistence.
    if (error?.response?.status === 409 && error.response.data?.error === 'You have already reported this content') {
      return { action: 'already_reported' };
    }
    throw error;
  }
}

// Keep backend/debug text out of user-action toasts. The editor keeps its input.
export function reportFailureMessage(error) {
  const status = error?.response?.status;
  if (status === 429) return 'Too many reports. Please try again shortly.';
  if (status === 401) return 'Your session needs to reconnect. Your details are kept.';
  if (status === 403 || status === 404) return 'This content is no longer available to report.';
  if (status === 400 || status === 422) return 'This report could not be accepted. Your details are kept.';
  return 'Report not confirmed. Please try again.';
}
