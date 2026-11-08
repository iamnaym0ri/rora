import { createPostingJobs } from './postingJobs.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { confirmRora } from './confirmRora.js';

export const versePostingJobs = createPostingJobs({ boundary: nativeSessionBoundary,
  onPosted: () => confirmRora('Posted', { celebrate: true }) });
