import { publishPostStats } from './postStatsLink.js';

// The app's client, loaded when the first view is sent (and replaceable in tests).
const defaultPost = (url) => import('../../axios.jsx').then(({ default: axios }) => axios.post(url));

// Release 2.2.19n (owner, 20 Nov: N2): "views count when a work is clicked on in the joined verse feed or any kind of
// interaction with the work will count as a view because its the only way we know the user saw the work definitively
// ... also make it increase instantaneously like how likes function".
//
// recordPostView is called when a work opens (the Joined feed's overlay, the work inside its Verse) and on any
// interaction with it (star or like, comment, share, save). It sends one view per account and post per session; the
// server counts each person once per post, ever (record_post_view). When this person has not viewed it before
// (`viewerViewed` false), the count shown goes up by one at once; the server's answer then settles it everywhere
// (postStatsLink). A failure is quiet: a view is a measurement, never a reason to interrupt the reader.

const POST_ID = /^[1-9]\d{0,18}$/;
const sent = new Map(); // `${account}:${post}` -> promise

export function resetPostViewsForTests() { sent.clear(); }

export function recordPostView({ accountId, postId, viewCount, viewerViewed, post = defaultPost } = {}) {
  const id = String(postId ?? '');
  if (!accountId || !POST_ID.test(id)) return null;
  const key = `${accountId}:${id}`;
  if (sent.has(key)) return sent.get(key);
  const before = Math.max(0, Number(viewCount) || 0);
  if (viewerViewed === false) publishPostStats(accountId, id, { viewCount: before + 1 });
  const flight = Promise.resolve()
    .then(() => post(`/verses/posts/${id}/view`))
    .then((response) => {
      const raw = response?.data?.viewCount;
      const counted = raw == null || raw === '' ? NaN : Number(raw);
      if (Number.isFinite(counted) && counted >= 0) publishPostStats(accountId, id, { viewCount: counted, exact: true });
      return response?.data ?? null;
    })
    .catch(() => {
      sent.delete(key); // another interaction may try again
      // The view was not counted: the early +1 is taken back, so the number shown stays true.
      if (viewerViewed === false) publishPostStats(accountId, id, { viewCount: before, exact: true });
      return null;
    });
  sent.set(key, flight);
  return flight;
}
