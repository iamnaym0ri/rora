export default function optionalAuth(req, _res, next) {
  if (req.session?.user) {
    req.user = req.session.user;
  }
  next();
}
