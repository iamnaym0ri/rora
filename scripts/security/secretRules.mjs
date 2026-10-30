// The secret rules shared by the tracked-tree scan (scan-secrets.mjs) and the
// history scan (scan-secret-history.mjs), so both always apply the same set.
import crypto from 'node:crypto';

export const PATTERN_RULES = [
  {
    id: 'database-url-password',
    pattern: /postgres(?:ql)?:\/\/[^:\s/@]+:[^@\s/]+@[^\s"'`<>]+/gi,
  },
  {
    id: 'supabase-secret-key',
    pattern: /\bsb_secret_[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    id: 'anthropic-api-key',
    pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    id: 'openai-api-key',
    pattern: /\bsk-(?!ant-)(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    id: 'github-token',
    pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  },
  {
    id: 'google-api-key',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
  },
  {
    id: 'stripe-secret-key',
    pattern: /\bsk_(?:live|test)_[A-Za-z0-9]{20,}\b/g,
  },
];

export const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
export const INLINE_ALLOW_PATTERN = /secret-scan:\s*allow=([a-z0-9-]+(?:,[a-z0-9-]+)*)/i;

export function matchFingerprint(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hasInlineAllowance(line, ruleId) {
  const match = line.match(INLINE_ALLOW_PATTERN);
  if (!match) return false;
  return match[1].split(',').includes(ruleId);
}

export function decodeJwtPayload(candidate) {
  try {
    const payload = candidate.split('.')[1];
    const decoded = Buffer.from(payload, 'base64url').toString('utf8');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export function lineMatches(line) {
  const matches = [];
  for (const rule of PATTERN_RULES) {
    for (const match of line.matchAll(rule.pattern)) {
      matches.push({ rule: rule.id, value: match[0] });
    }
  }

  for (const match of line.matchAll(JWT_PATTERN)) {
    const payload = decodeJwtPayload(match[0]);
    if (payload?.role === 'service_role') {
      matches.push({ rule: 'supabase-service-role-jwt', value: match[0] });
    }
  }

  return matches;
}
