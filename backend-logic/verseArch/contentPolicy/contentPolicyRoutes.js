import express from 'express';
import requireAuth from '../../middlewares/requireAuth.js';
import { rateLimitKeyed } from '../../shared/rateLimit.js';
import { logger } from '../../shared/logger.js';
import { declareRoute } from '../configCore/routeCapabilityRegistry.js';
import { contentPolicyService } from './contentPolicyService.js';
const PATH = '/:id/content-policy';
for (const method of ['GET', 'PATCH']) declareRoute({ method, path: PATH, classification: 'auth_only' });
export function createContentPolicyRouter({ service = contentPolicyService, auth = requireAuth, limit = rateLimitKeyed } = {}) {
  const router = express.Router();
  const handle = write => async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const userId = req.user?.id ?? req.session?.user?.id;
      if (!userId) return res.status(401).json({ code:'UNAUTHENTICATED' });
      const { allowed } = await limit({ key:`verse-content-policy:${write ? 'write' : 'read'}:${userId}`, windowSec:60, limit:write ? 30 : 120 });
      if (!allowed) return res.status(429).json({ code:'rate_limited' });
      const args = { verseId:req.params.id, userId, body:req.body };
      return res.json(await (write ? service.write(args) : service.read(args)));
    } catch (err) {
      if (err.httpStatus && err.code) return res.status(err.httpStatus).json({ code:err.code });
      logger.error({ err, where:'verse.contentPolicy', verseId:req.params.id }, 'Verse content policy unavailable');
      return res.status(503).json({ code:'content_policy_unavailable' });
    }
  };
  router.get(PATH, auth, handle(false));
  router.patch(PATH, auth, handle(true));
  return router;
}
export default createContentPolicyRouter();
