import { createPostingJobs } from './postingJobs.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { confirmRora } from './confirmRora.js';
import axios from '../axios.jsx';
import { createPostingDiagnostics } from './postingDiagnostics.js';

export const versePostingJobs = createPostingJobs({ boundary: nativeSessionBoundary,
  onUnconfirmed: createPostingDiagnostics({ http: axios, boundary: nativeSessionBoundary, releaseId: import.meta.env?.VITE_BUILD_SHA || 'unknown' }),
  onPosted: () => confirmRora('Posted', { celebrate: true }) });
