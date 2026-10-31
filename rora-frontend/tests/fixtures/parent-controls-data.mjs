// Synthetic server responses from parentControlsService at c6ec95a5 (.3).
export const parentControlLink = { linkId: '22222222-2222-4222-8222-222222222222', state: 'active', role: 'parent',
  teen: { userId: 999, username: 'fixture-teen', displayName: 'Fixture teen' }, parent: { userId: 998, username: 'fixture-parent', displayName: 'Fixture parent' } };
export function parentControlsData(role = 'parent') {
  const paths = {
    'privacy.profileVisibility': [['public', 'friends', 'private'], 'friends'],
    'privacy.friendRequestPolicy': [['everyone', 'friends_of_friends', 'none'], 'friends_of_friends'],
    'privacy.directMessagePolicy': [['everyone', 'friends', 'none'], 'friends'],
    'privacy.showOnlineStatus': [[true, false], true],
    'privacy.verseActivityVisibility': [['public', 'friends', 'self'], 'friends'],
    'privacy.friendsActivityVisibility': [['public', 'friends', 'self'], 'self'],
    'verseSystem.data.allowPersonalization': [[true, false], false],
    'verseSystem.data.allowTasteLearning': [[true, false], false],
    'verseSystem.data.allowCooccurrenceLearning': [[true, false], false],
    'minorMode.dmsFromFollowedOnly': [[true, false], true],
    'minorMode.adultDiscovery': [[true, false], false],
  };
  return { ok: true, role, controls: { revision: 0, controls: Object.fromEntries(Object.entries(paths).map(([path, [allowed, value]]) =>
    [path, { effective: value, lockedTo: null, allowed, minorDefault: value, loosened: false, kind: path.startsWith('minorMode.') ? 'minor_mode_rule' : 'setting' }])),
  dailyLimitMinutes: null, purchases: { offered: false, restricted: true, explanation: 'Rora has no purchases or payments.' },
  lockedByLaw: [{ item: 'push quiet hours', reason: 'Kept for every 16-17 account' }, { item: 'no purchases or payments', reason: 'Rora offers none' }], defaults: [], restoreOnEnd: [] } };
}
export function parentUsageData() {
  return { ok: true, timeZone: 'UTC', timeZoneKnown: false, days: [{ day: '2026-10-30', seconds: null, complete: false },
    { day: '2026-10-29', seconds: 0, complete: true }, { day: '2026-10-28', seconds: 240, complete: false }],
  limit: { dailyLimitMinutes: null, usedTodaySeconds: 0, reached: false, resetsAt: '2026-10-31T00:00:00Z' } };
}
