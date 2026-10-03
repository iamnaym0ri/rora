// Routes whose only authority is a bearer credential: they never load, extend
// or re-save the web session, even when the request carries its cookie.
//
// The notification display routes are called by the native renderer, and on
// Android its HTTP stack shares the WebView's process-wide cookie handler, so
// those requests arrive with `connect.sid` attached. Loading the session there
// would re-save the whole session on every push (`rolling`, plus
// sessionTimeout's lastActivity stamp): a lost-update race with the app's own
// requests, and a web session kept alive by background notification fetches,
// which would defeat the idle expiry the notification contract relies on (r5
// §8). The display credential is their whole authority (pushDisplayService).
const SESSIONLESS_ROUTES = [
  /^\/rora\/main\/push\/display(?:\/(?:avatar|binding))?\/?$/,
];

export function isSessionlessRoute(path) {
  const value = String(path || "");
  return SESSIONLESS_ROUTES.some((route) => route.test(value));
}

/** `middleware`, except on a sessionless route, where the request skips it. */
export function unlessSessionless(middleware) {
  return (req, res, next) => (isSessionlessRoute(req.path) ? next() : middleware(req, res, next));
}
