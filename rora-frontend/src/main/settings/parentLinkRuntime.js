import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { createParentLinkChanges } from './parentLinkChanges.js';
export const parentLinkChanges = createParentLinkChanges(nativeSessionBoundary);
