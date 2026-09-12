import { randomBytes, timingSafeEqual } from 'node:crypto';

// Passport's default session store has no expiry or initiating-account check.
// Keep its session-backed protocol, and persist consumption before exchanging
// the provider's own single-use authorization code.
export class OAuthStateStore {
  constructor(provider) { this.key = `oauthState:${provider}`; }
  store(req, callback) {
    if (!req.session?.save) return callback(new Error('OAuth state session unavailable'));
    const state = randomBytes(32).toString('hex');
    req.session[this.key] = {
      state, expiresAt: Date.now() + 15 * 60 * 1000,
      userId: req.session.oauthIntent?.intent === 'connect' ? Number(req.session.user?.id) : null,
    };
    req.session.save(error => callback(error, error ? undefined : state));
  }
  verify(req, supplied, callback) {
    const saved = req.session?.[this.key];
    if (!saved || !req.session?.save) return callback(null, false, { message: 'OAuth state missing or already used' });
    delete req.session[this.key];
    const input = Buffer.from(typeof supplied === 'string' ? supplied : '');
    const expected = Buffer.from(saved.state);
    const valid = input.length === expected.length && timingSafeEqual(input, expected)
      && Date.now() < saved.expiresAt
      && (saved.userId === null || saved.userId === Number(req.session.user?.id));
    req.session.save(error => callback(error, !error && valid, { message: 'OAuth state invalid, expired or account changed' }));
  }
}
