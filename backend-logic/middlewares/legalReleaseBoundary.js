import { assertLegalReleaseReady } from '../../shared/legal/releaseGuard.mjs';

export function createLegalReleaseBoundary(assertReady = assertLegalReleaseReady) {
 return function legalReleaseBoundary(req, res, next) {
  // Reading/help is public in the frontend. These exact backend routes also
  // remain reachable while collection is closed. Run BEFORE body parsing.
  const publicRoute = (req.method === 'GET' && ['/', '/health', '/rora/main/legal/catalog', '/rora/main/csrf'].includes(req.path))
    || (req.method === 'POST' && req.path === '/rora/main/logout');
  // /media is separately guarded by the atomic SQL cutover capability and its
  // per-object authority. This exception does not open account collection.
  if (publicRoute || req.method === 'OPTIONS' || (['GET','HEAD'].includes(req.method) && req.path.startsWith('/media/'))) return next();
  try {
    const release = assertReady();
    if (req.method === 'POST' && ['/rora/main/auth/signup/eligibility', '/rora/main/auth/complete-birthday'].includes(req.path)
      && req.get('X-Rora-Privacy-Document') !== release.intendedSelection.privacy) {
      return res.status(409).set('Cache-Control', 'no-store').json({ code: 'legal_version_stale', message: 'Reload Rora to see the current birthday privacy information before continuing.' });
    }
    return next();
  }
  catch {
    return res.status(503).set('Cache-Control', 'no-store').json({
      code: 'legal_release_not_ready', message: 'Account features are temporarily unavailable. You can still read our policies, contact us or log out.',
    });
  }
 };
}
export const legalReleaseBoundary = createLegalReleaseBoundary();
