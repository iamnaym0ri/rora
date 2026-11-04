import { serializeRequest, serializeResponse, serializeError } from './logPrivacy.js';

// PS-MON-API-061: pino binds req before Express sets req.route. Read the
// declared pattern again at completion; never derive it from a URL/baseUrl
// (a dynamic mount can contain a user ID, invite or portal credential).
// Router-relative patterns are intentional. Unknown/unsupported patterns are
// null, and the original request/method, response/status and correlation stay.
function completed(req, fields) {
  const route = typeof req.route?.path === 'string'
    ? serializeRequest({ route: req.route }).route
    : undefined;
  return { ...fields, route: route ?? null };
}

export function createHttpLoggingOptions(logger) {
  return {
    logger,
    wrapSerializers: false,
    serializers: { req: serializeRequest, res: serializeResponse, err: serializeError },
    autoLogging: { ignore: (req) => req.url === '/' || req.url === '/health' },
    customProps: (req) => ({ requestId: req.requestId }),
    customSuccessObject: (req, _res, fields) => completed(req, fields),
    customErrorObject: (req, _res, _err, fields) => completed(req, fields),
  };
}
