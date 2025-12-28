// middlewares/requireAuth.js
export default function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  // normalize access
  req.user = req.session.user;
  next();
}

