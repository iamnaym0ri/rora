import { trustedShareUrl } from '../../platform/sharePolicy.js';

// walkthrough.17: only a current read projection grants sharing. Mutation
// echoes, visibility labels and the parent Verse cannot grant it to a work.
export function recipeWorkShareTarget(work) {
  if (work?.capabilities?.canShare !== true || work?.share?.type !== 'verse-post') return null;
  const id = String(work.share.id ?? '');
  const url = trustedShareUrl(work.share.url);
  if (!/^[1-9]\d*$/.test(id) || !url) return null;
  const parsed = new URL(url);
  if (parsed.search || parsed.pathname !== `/s/verse-post/${id}/work`) return null;
  return { type: 'verse-post', id, url };
}

export function canShareRecipeWork(work) {
  return recipeWorkShareTarget(work) !== null;
}
