import { useEffect, useState } from 'react';
import { authoredPosts } from './authoredPosts.js';

export default function useAuthoredPosts(scope, canonical, enabled = true) {
  const [, refresh] = useState(0);
  useEffect(() => authoredPosts.subscribe(() => refresh(value => value + 1)), []);
  return enabled ? authoredPosts.merge(scope, canonical) : canonical;
}
