import { validateSessionUser } from "../roraArch/contracts/sessionGuard.js";

export default async function optionalAuth(req, res, next) {
  if (!req.session?.user) {
    next();
    return;
  }

  const auth = await validateSessionUser(req, res, { useCache: true });
  if (auth.ok) {
    req.user = req.session.user;
  }
  next();
}
