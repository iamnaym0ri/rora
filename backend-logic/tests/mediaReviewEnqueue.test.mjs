import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

let queued = [];
mock.module('../shared/db.js', { namedExports: { supabase: {
  from(table) {
    assert.equal(table, 'moderation_media_jobs');
    return { async upsert(rows) { queued.push(...rows); return { error: null }; } };
  },
} } });
mock.module('../moderationArch/moderation/policyService.js', {
  namedExports: { isClassifierEnabled: async () => true },
});
mock.module('../moderationArch/shared/audit.js', {
  namedExports: { recordSystemEvent: async () => {} },
});
const { queueForMediaReview } = await import('../moderationArch/moderation/asyncMediaReview.js');
const subject = { subject_type: 'post', subject_id: '70001', user_id: 1 };

test('Main visualMedia payload queues every selected object', async () => {
  queued = [];
  await queueForMediaReview({ ...subject, media_payload: {
    visualMedia: ['https://fixture.invalid/a.jpg', 'https://fixture.invalid/b.mp4'],
    caption: 'Harmless synthetic fixture',
  } });
  assert.deepEqual(queued.map(row => row.media_url), [
    'https://fixture.invalid/a.jpg', 'https://fixture.invalid/b.mp4',
  ]);
});

test('filtering an empty attachment does not transfer its type to another object', async () => {
  queued = [];
  await queueForMediaReview({ ...subject, media_payload: [
    { type: 'image' }, { url: 'https://fixture.invalid/clip', type: 'video' },
  ] });
  assert.equal(queued.length, 1);
  assert.equal(queued[0].media_type, 'video');
});

test('existing single-object media still queues once', async () => {
  queued = [];
  await queueForMediaReview({ ...subject,
    media_payload: { url: 'https://fixture.invalid/a.jpg', type: 'image' },
  });
  assert.equal(queued.length, 1);
  assert.equal(queued[0].subject_id, subject.subject_id);
});

test('2.2.19z #2693/#2708: a whole profile (user_profile:<id>, verse_profile:<subaccountId>) queues nothing; slot subjects and other subjects still queue', async () => {
  queued = [];
  const pictures = ['https://legacyhost.supabase.co/storage/v1/object/public/pfp/a.jpg', 'https://fixture.invalid/banner.jpg'];
  await queueForMediaReview({ subject_type: 'user_profile', subject_id: '28', user_id: 28, media_payload: pictures.map((url) => ({ url, type: 'image' })) });
  await queueForMediaReview({ subject_type: 'user_profile', subject_id: 28, user_id: 28, media_payload: [{ url: pictures[0], type: 'image' }] });
  assert.equal(queued.length, 0, 'the profile-update hook and the recovery sweep queue no account-level profile media');

  // #2708: a Verse persona (verse_profile:<subaccountId>) is a whole profile too.
  await queueForMediaReview({ subject_type: 'verse_profile', subject_id: '901', user_id: 28, media_payload: [{ url: 'http://rora-tail-gateway.railway.internal:8080/storage/v1/object/public/rora-media/b.jpg', type: 'image' }] });
  assert.equal(queued.length, 0, 'the persona hook queues no persona-level media');

  await queueForMediaReview({ subject_type: 'user_profile', subject_id: '28:profile_picture', user_id: 28, media_payload: [{ url: pictures[1], type: 'image' }] });
  await queueForMediaReview({ subject_type: 'verse_profile', subject_id: '901:banner', user_id: 28, media_payload: [{ url: pictures[1], type: 'image' }] });
  await queueForMediaReview({ subject_type: 'post', subject_id: '70002', user_id: 28, media_payload: [{ url: pictures[1], type: 'image' }] });
  assert.deepEqual(queued.map((row) => `${row.subject_type}:${row.subject_id}`), ['user_profile:28:profile_picture', 'verse_profile:901:banner', 'post:70002']);
});
