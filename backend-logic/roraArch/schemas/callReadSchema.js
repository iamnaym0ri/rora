import { z } from 'zod';
const id = z.string().refine(s => /^[1-9][0-9]{0,18}$/.test(s) && BigInt(s) <= 9223372036854775807n);
export const callStateQuery = z.object({ sessionId: id });
export const callHistoryQuery = z.object({
  scope: z.enum(['main', 'verse']).default('main'),
  threadId: z.string().min(1).max(200), verseKey: z.string().min(1).max(50).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
  before: z.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/).refine(value => {
    const decoded = Buffer.from(value, 'base64url').toString('utf8');
    return id.safeParse(decoded).success && Buffer.from(decoded).toString('base64url') === value;
  }).optional(),
}).refine(q => q.scope === 'main' ? q.verseKey == null : !!q.verseKey);
export const validateCallQuery = schema => (req, res, next) => {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ code: 'invalid_call_query' });
  res.setHeader('Cache-Control', 'private, no-store');
  // Express 5 exposes query as a getter. Pass parsed values without assigning it.
  req.callQuery = parsed.data; return next();
};
