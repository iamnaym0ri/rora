import { trustedShareUrl } from '../../../platform/sharePolicy.js';

// Public walls need the server's canonical Verse link: a slug alone is not a
// Verse id. The work link uses its existing canonical native work id, on that
// same approved public origin. Neither link grants access.
export function publicShowcaseShareUrl(wallUrl, target, workId) {
  const wall = trustedShareUrl(wallUrl);
  if (!wall || !/^\/s\/verse\/[^/]+/.test(new URL(wall).pathname)) return null;
  if (target === 'wall') return wall;
  if (target !== 'work' || !/^[1-9][0-9]*$/.test(String(workId))) return null;
  return new URL(`/s/verse-post/${encodeURIComponent(String(workId))}`, wall).href;
}
