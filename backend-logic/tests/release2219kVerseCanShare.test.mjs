// Release 2.2.19k (laptop notes 5): the Verse engagement row's viewer.canShare follows the share rule every share path
// enforces (owner: "share button ( ONLY if its a public verse)"): not invite-only, and public.
import { describe, expect, test, vi } from 'vitest';

vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
process.env.SUPABASE_URL ||= 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'ci-fixture-key';
describe('the Verse engagement row offers Share on the same rule (laptop notes 5)', () => {
  test('viewer.canShare: public yes; unlisted and invite-only no', async () => {
    const { projectCardEngagement } = await import('../roraArch/services/verseEngagementService.js');
    const card = (verse, inviteOnly = false) => ({ verseId: 300, verse: { slug: 'v', ...verse }, isRora: false, inviteOnly,
      isOwner: false, everJoined: false, activeMember: false, commentAccess: 'counts_only', membersOnly: false, anonymous: false, author: null });
    expect(projectCardEngagement(card({ visibility: 'public' })).viewer.canShare).toBe(true);
    expect(projectCardEngagement(card({ visibility: 'unlisted' })).viewer.canShare).toBe(false);
    expect(projectCardEngagement(card({ visibility: 'invite_only' }, true)).viewer.canShare).toBe(false);
    expect(projectCardEngagement(card({ visibility: 'public' }, true)).viewer.canShare).toBe(false);
  });
});
