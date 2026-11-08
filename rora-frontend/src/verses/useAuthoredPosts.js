import { useEffect, useState } from 'react';
import { authoredPosts } from './authoredPosts.js';
import { versePublishedPosts } from '../platform/versePublishedPosts.js';

export default function useAuthoredPosts(scope, canonical, enabled = true) {
  const [, refresh] = useState(0);
  useEffect(() => authoredPosts.subscribe(() => refresh(value => value + 1)), []);
  useEffect(() => enabled ? versePublishedPosts.watch(scope) : undefined,
    [enabled, scope.account, scope.verseId, scope.persona]); // eslint-disable-line react-hooks/exhaustive-deps -- primitive scope identity
  return enabled ? authoredPosts.merge(scope, canonical) : canonical;
}
