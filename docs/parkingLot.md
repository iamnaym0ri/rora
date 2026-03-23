{
  "message": "request errored",
  "severity": "info",
  "attributes": {
    "time": "2026-03-23T19:54:40.042Z",
    "service": "rora-backend",
    "req": {
      "id": 4888,
      "method": "POST",
      "url": "/rora/main/moderation/bug-report",
      "query": {},
      "params": {},
      "headers": {
        "host": "api.rorasocial.com",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:148.0) Gecko/20100101 Firefox/148.0",
        "content-length": "228",
        "accept": "application/json, text/plain, */*",
        "accept-encoding": "gzip, deflate, br, zstd",
        "accept-language": "en-US,en;q=0.9",
        "content-type": "application/json",
        "cookie": "connect.sid=s%3AqUqm44wIDAOKCTQ6ZDpH47kClyZihxDx.JipeZpjXi2%2FI0gyTrSsljDVJ64BPtkDZAxTMJ8mEdJA; XSRF-TOKEN=QlTl1k0yqQnPmyK6DNMKnSowFIYiWhRczutGbFfRDrI",
        "origin": "https://rorasocial.com",
        "priority": "u=0",
        "referer": "https://rorasocial.com/",
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-site",
        "sec-gpc": "1",
        "te": "trailers",
        "x-csrf-token": "QlTl1k0yqQnPmyK6DNMKnSowFIYiWhRczutGbFfRDrI",
        "x-forwarded-for": "172.56.25.120",
        "x-forwarded-host": "api.rorasocial.com",
        "x-forwarded-proto": "https",
        "x-railway-edge": "railway/us-east4-eqdc4a",
        "x-railway-request-id": "Hzeq0opzToegG7D6Cx5-qw",
        "x-real-ip": "172.56.25.120",
        "x-request-start": "1774295679885",
        "x-requested-with": "XMLHttpRequest"
      },
      "remoteAddress": "100.64.0.16",
      "remotePort": 13514
    },
    "requestId": "6c17e832-f682-40d0-87b2-67ae62f253e1",
    "res": {
      "statusCode": 500,
      "headers": {
        "x-request-id": "6c17e832-f682-40d0-87b2-67ae62f253e1",
        "content-security-policy": "default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' https: 'unsafe-inline';upgrade-insecure-requests",
        "cross-origin-opener-policy": "same-origin",
        "cross-origin-resource-policy": "same-origin",
        "origin-agent-cluster": "?1",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "x-dns-prefetch-control": "off",
        "x-download-options": "noopen",
        "x-frame-options": "SAMEORIGIN",
        "x-permitted-cross-domain-policies": "none",
        "x-xss-protection": "0",
        "strict-transport-security": "max-age=15552000; includeSubDomains; preload",
        "access-control-allow-origin": "https://rorasocial.com",
        "vary": "Origin",
        "access-control-allow-credentials": "true",
        "content-type": "application/json; charset=utf-8",
        "content-length": "39",
        "etag": "W/\"27-a6YaVF7ILWi5a2je8x/lGVUU0FI\"",
        "set-cookie": [
          "connect.sid=s%3AqUqm44wIDAOKCTQ6ZDpH47kClyZihxDx.JipeZpjXi2%2FI0gyTrSsljDVJ64BPtkDZAxTMJ8mEdJA; Path=/; Expires=Tue, 24 Mar 2026 19:54:40 GMT; HttpOnly; Secure; SameSite=None"
        ]
      }
    },
    "err": {
      "type": "Error",
      "message": "failed with status code 500",
      "stack": "Error: failed with status code 500\n    at onResFinished (/app/node_modules/pino-http/logger.js:115:39)\n    at ServerResponse.onResponseComplete (/app/node_modules/pino-http/logger.js:178:14)\n    at ServerResponse.emit (node:events:531:35)\n    at onFinish (node:_http_outgoing:1084:10)\n    at callback (node:internal/streams/writable:766:21)\n    at afterWrite (node:internal/streams/writable:710:5)\n    at afterWriteTick (node:internal/streams/writable:696:10)\n    at process.processTicksAndRejections (node:internal/process/task_queues:88:21)"
    },
    "responseTime": 128,
    "level": "info"
  },
  "tags": {
    "project": "694d97d3-76cc-4fac-a1e0-1c376221b722",
    "environment": "85b92c97-449a-42ec-9919-0be2d81e43b8",
    "service": "6c69ae7e-7a42-40a1-9cf7-45936d7e298c",
    "deployment": "0f574492-e940-4d9d-b222-620fdd0aa5c0",
    "replica": "df4cd656-1194-4037-9f91-226f173bda95"
  },
  "timestamp": "2026-03-23T19:54:48.813405858Z"
}