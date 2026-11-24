import { assertLegalServingReady } from '../../shared/legal/releaseGuard.mjs';
import { scheduledLegalPair } from '../roraArch/contracts/legalCatalog.js';

// WHAT THIS BOUNDARY IS FOR
// ============================================================================
// No request may collect personal data, or record agreement, under documents
// Rora cannot attest. That is the whole job.
//
// It used to run on `assertLegalReleaseReady()` — the check that decides
// whether the intended future Terms/Privacy pair may be ACTIVATED. That check
// is false on purpose while existing account holders are inside the advance
// notice period for those documents, so this boundary answered 503 to signup,
// login, password reset and every account API for a reason with nothing to do
// with the request in front of it. A future effective date is not an outage,
// and an existing account holder must never have to accept a policy that does
// not apply to them yet in order to read it, get help, exercise a right or
// leave.
//
// The question an ordinary request actually depends on is narrower and true
// today: are the documents this deployment SHOWS attestable, and is the
// birthday notice the client displayed the one Rora is currently serving?
// Activation of the later pair stays gated where it belongs — in
// `activateLegalCatalog.mjs` and in the services only the new documents
// describe.

// Reachable even when the shown documents cannot be attested. Reading a policy,
// seeing what you agreed to, reporting a problem, leaving, and signing in to do
// any of those collect nothing new. Closing them would answer Rora's own
// failure by trapping the account holder inside it. Recording agreement is
// deliberately NOT here: consent to a document we cannot attest is the exact
// thing this boundary exists to prevent.
const OPEN_WHEN_UNATTESTABLE = new Map([
  ['GET', new Set([
    '/', '/health',
    '/rora/main/csrf',
    '/rora/main/legal/catalog',
    '/rora/main/legal/consent-status',
    '/rora/main/account/deletion',
  ])],
  ['POST', new Set([
    '/rora/main/logout',
    '/rora/main/login',
    '/rora/main/auth/password/forgot',
    '/rora/main/auth/password/reset',
    '/rora/main/account/deletion',
    '/rora/main/moderation/bug-report',
    '/rora/main/moderation/feedback',
  ])],
  ['DELETE', new Set(['/rora/main/account/deletion'])],
]);

// The two routes whose lawfulness depends on what the client displayed. They
// are pinned to the document actually being served — never to a later one the
// client had no way to show.
const BIRTHDAY_ROUTES = new Set(['/rora/main/auth/signup/eligibility', '/rora/main/auth/complete-birthday']);

// #2692: from 00:00 UTC on its effective date the reviewed upcoming Privacy Policy is the one being served too
// (contracts/legalCatalog.js scheduledLegalPair), so a client showing it is current, not stale.
export function createLegalReleaseBoundary(assertServing = assertLegalServingReady, scheduled = scheduledLegalPair) {
 return function legalReleaseBoundary(req, res, next) {
  // Runs BEFORE body parsing, so a rejected request never has its payload read.
  if (req.method === 'OPTIONS') return next();
  // /media is separately guarded by the atomic SQL cutover capability and its
  // per-object authority. This exception does not open account collection.
  if (['GET', 'HEAD'].includes(req.method) && req.path.startsWith('/media/')) return next();
  let shown;
  try { ({ shown } = assertServing()); }
  catch {
   if (OPEN_WHEN_UNATTESTABLE.get(req.method)?.has(req.path)) return next();
   return res.status(503).set('Cache-Control', 'no-store').json({
    code: 'legal_release_not_ready', message: 'Account features are temporarily unavailable. You can still read our policies, contact us or log out.',
   });
  }
  if (req.method === 'POST' && BIRTHDAY_ROUTES.has(req.path) && ![shown.privacy, scheduled()?.privacy].includes(req.get('X-Rora-Privacy-Document') || null)) {
   return res.status(409).set('Cache-Control', 'no-store').json({ code: 'legal_version_stale', message: 'Reload Rora to see the current birthday privacy information before continuing.' });
  }
  return next();
 };
}
export const legalReleaseBoundary = createLegalReleaseBoundary();
