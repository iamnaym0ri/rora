export default function checkHeaders(req, res, next) {
  if (req.headers["x-internal-key"] !== process.env.INTERNAL_API_KEY) {
    return res.status(401).json({ message: "Forbidden" });
 }
  next();
}