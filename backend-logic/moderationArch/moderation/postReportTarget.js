// Reporting resolves coordinates without returning target content or granting reads.
import { supabase } from '../../shared/db.js';
const CODES = { 400: 'invalid_report_target', 404: 'report_target_not_found', 503: 'report_unavailable' };
const fail = (message, status, code = CODES[status]) => Object.assign(new Error(message), { status, code });
export async function resolvePostReportTarget(subjectId, reporterUserId, reporterSubaccountId = null) {
  const id = String(subjectId);
  if (!/^[1-9]\d*$/.test(id) || BigInt(id) > 9223372036854775807n) throw fail('Invalid post id', 400);
  const { data: post, error } = await supabase.from('rora_posts')
    .select('id,user_id,verse_id,verse_type,verse_subaccount_id').eq('id', id).maybeSingle();
  if (error) throw fail('Unable to file this report right now', 503);
  if (!post) throw fail('That content could not be found', 404);
  if (Number(post.user_id) === Number(reporterUserId)) throw fail('You cannot report your own content', 400, 'report_own_content');
  const originArchitecture = post.verse_type || post.verse_subaccount_id ? 'verse' : 'main';
  let ownSubaccountId = null;
  if (originArchitecture === 'verse' && reporterSubaccountId != null) {
    const { data: sub, error: subError } = await supabase.from('verse_sub_accounts')
      .select('id,user_id,verse_id,versetype,deactivated_at,purged_at').eq('id', reporterSubaccountId).maybeSingle();
    if (subError) throw fail('Unable to file this report right now', 503);
    const sameVerse = /^\d+$/.test(String(post.verse_id))
      ? String(sub?.verse_id) === String(post.verse_id)
      : sub?.versetype === post.verse_type;
    // Older Main callers sent the author's persona. Never attribute a report
    // to it; Main account attribution remains sufficient to report content.
    if (sub && Number(sub.user_id) === Number(reporterUserId) && sameVerse && !sub.deactivated_at && !sub.purged_at) ownSubaccountId = sub.id;
  }
  return { subjectId: String(post.id), originArchitecture, verseType: post.verse_type || null, reporterSubaccountId: ownSubaccountId };
}
