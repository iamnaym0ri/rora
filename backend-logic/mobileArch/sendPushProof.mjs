// Server-only, explicit one-shot utility. Credentials arrive via restricted files,
// never arguments, frontend bundle, recipient query params or a public endpoint.
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { connect } from 'node:http2';
import Redis from 'ioredis';
import { decryptField } from '../shared/protectedData.js';
import { logger } from '../shared/logger.js';
import { mobileTrialConfig } from './trialConfig.js';
const jwt = (header, claims, key, algorithm, options = {}) => {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${encode(header)}.${encode(claims)}`;
  return `${body}.${createSign(algorithm).update(body).end().sign({ key, ...options }).toString('base64url')}`;
};
let redis;
try {
  if (!mobileTrialConfig()) throw new Error('disabled');
  const userId = Number(process.env.RORA_TRIAL_PUSH_USER_ID);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error('designated account required');
  redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, retryStrategy: () => null });
  redis.on('error', () => {});
  const raw = await redis.getdel(`rora:mobile-trial:push:${userId}`);
  if (!raw) throw new Error('registration missing');
  const registration = JSON.parse(raw);
  if (registration.userId !== userId || registration.expiresAt <= Date.now()) throw new Error('registration expired');
  const token = decryptField({ purpose: 'mobile-push', context: registration.id, ciphertext: registration.sealedToken });
  const now = Math.floor(Date.now() / 1000);
  if (registration.platform === 'ios') {
    const config = JSON.parse(readFileSync(process.env.RORA_TRIAL_APNS_CONFIG_FILE, 'utf8'));
    if (config.topic !== 'com.rorasocial.trial' || !/^[A-Z0-9]{10}$/.test(config.teamId) || !/^[A-Z0-9]{10}$/.test(config.keyId)) throw new Error('invalid APNs configuration');
    const authorization = jwt({ alg: 'ES256', kid: config.keyId }, { iss: config.teamId, iat: now }, readFileSync(config.privateKeyFile), 'SHA256', { dsaEncoding: 'ieee-p1363' });
    // Development signing only. Production APNs is deliberately outside B2.
    const client = connect('https://api.sandbox.push.apple.com');
    try {
      await new Promise((resolve, reject) => {
        client.on('error', reject);
        const request = client.request({ ':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${authorization}`, 'apns-topic': config.topic, 'apns-push-type': 'alert', 'apns-expiration': '0' });
        let status;
        request.on('response', headers => { status = headers[':status']; });
        request.on('data', () => {});
        request.on('error', reject);
        request.on('end', () => status === 200 ? resolve() : reject(new Error('APNs rejected')));
        request.setTimeout(10000, () => request.destroy(new Error('timeout')));
        request.end(JSON.stringify({ aps: { alert: { title: 'Rora trial', body: 'Your test notification arrived.' }, sound: 'default' }, target: '/app' }));
      });
    } finally { client.close(); }
  } else {
    const account = JSON.parse(readFileSync(process.env.RORA_TRIAL_FCM_SERVICE_ACCOUNT_FILE, 'utf8'));
    if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(account.project_id)) throw new Error('invalid FCM project');
    const assertion = jwt({ alg: 'RS256', typ: 'JWT' }, { iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 300 }, account.private_key, 'RSA-SHA256');
    const auth = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(10000) });
    if (!auth.ok) throw new Error('FCM authentication rejected');
    const { access_token } = await auth.json();
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, { method: 'POST', headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ message: { token, notification: { title: 'Rora trial', body: 'Your test notification arrived.' }, data: { target: '/app' }, android: { priority: 'HIGH', ttl: '60s' } } }), signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('FCM rejected');
  }
  logger.info({ context: 'mobile.pushProof' }, 'Provider accepted the one-shot test notification; device delivery still needs observation');
} catch {
  logger.error({ context: 'mobile.pushProof' }, 'Test notification was not accepted; inspect configuration without logging tokens, and register again');
  process.exitCode = 1;
} finally { redis?.disconnect(); }
