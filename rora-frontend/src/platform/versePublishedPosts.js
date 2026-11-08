import axios from '../axios.jsx';
import { recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { createPublishedPostLifetime } from './publishedPostLifetime.js';
import { readPublishedPost, readPublishedPostProjection } from './publishedPostReads.js';
import { versePostingJobs } from './versePostingJobs.js';
import { authoredPosts } from '../verses/authoredPosts.js';
import { callPermissionActivity } from './callPermissionActivity.js';
import { postMediaView } from '../main/contracts/postAdmission.js';

export const versePublishedPosts = createPublishedPostLifetime({ store: recoveryStore, boundary: nativeSessionBoundary,
  jobs: versePostingJobs, read: (row, account, live) => readPublishedPost(axios, row, account, live),
  project: async (row, account, live) => {
    if (row.kind === 'showcase') return true;
    const scope = { account, verseId: row.verseId, persona: row.personaId };
    if (authoredPosts.has(scope, row.postId)) return true;
    const post = await readPublishedPostProjection(axios, row, account, live);
    if (!post || !live()) return false;
    if (postMediaView(post).removed) return 'removed';
    authoredPosts.rememberCanonical(scope, { ...post, composerOperationId: row.id });
    return authoredPosts.has(scope, row.postId);
  },
  settle: (...args) => authoredPosts.settle(...args),
  visible: () => callPermissionActivity.isActive() && (typeof document === 'undefined' || !document.hidden) });
authoredPosts.onRetired(event => { queueMicrotask(() => { void versePublishedPosts.cacheRetired(event).catch(() => {}); }); });
