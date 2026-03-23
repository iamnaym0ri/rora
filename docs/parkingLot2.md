{
  "message": "request errored",
  "severity": "info",
  "attributes": {
    "time": "2026-03-23T21:10:32.226Z",
    "service": "rora-backend",
    "req": {
      "id": 1578,
      "method": "POST",
      "url": "/rora/main/feed/share",
      "query": {},
      "params": {},
      "headers": {
        "host": "api.rorasocial.com",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:148.0) Gecko/20100101 Firefox/148.0",
        "content-length": "192",
        "accept": "application/json, text/plain, */*",
        "accept-encoding": "gzip, deflate, br, zstd",
        "accept-language": "en-US,en;q=0.9",
        "content-type": "application/json",
        "cookie": "XSRF-TOKEN=8cGVkKkeERuMI13FDEFStAYYgZqg4ZI1x_dYIRTgzz8; connect.sid=s%3AYsP8O9roe48x9K3KjiN4L-yZGs6ha9Ba.1slhVURNTps5BpkIKE3rMdYWblaktSVUIkjLNqRXVCg",
        "origin": "https://rorasocial.com",
        "priority": "u=0",
        "referer": "https://rorasocial.com/",
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-site",
        "sec-gpc": "1",
        "te": "trailers",
        "x-csrf-token": "8cGVkKkeERuMI13FDEFStAYYgZqg4ZI1x_dYIRTgzz8",
        "x-forwarded-for": "172.56.25.120",
        "x-forwarded-host": "api.rorasocial.com",
        "x-forwarded-proto": "https",
        "x-railway-edge": "railway/us-east4-eqdc4a",
        "x-railway-request-id": "7DseWcgkR3WR8iW_Cx5-qw",
        "x-real-ip": "172.56.25.120",
        "x-request-start": "1774300232006",
        "x-requested-with": "XMLHttpRequest"
      },
      "remoteAddress": "100.64.0.6",
      "remotePort": 51652
    },
    "requestId": "23d2be10-8198-429b-92ac-f682403dfaf3",
    "res": {
      "statusCode": 500,
      "headers": {
        "x-request-id": "23d2be10-8198-429b-92ac-f682403dfaf3",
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
        "content-length": "90",
        "etag": "W/\"5a-YmMvO9Rzy1Gl0zICBj+Q3NWA4PY\"",
        "set-cookie": [
          "connect.sid=s%3AYsP8O9roe48x9K3KjiN4L-yZGs6ha9Ba.1slhVURNTps5BpkIKE3rMdYWblaktSVUIkjLNqRXVCg; Path=/; Expires=Tue, 24 Mar 2026 21:10:32 GMT; HttpOnly; Secure; SameSite=None"
        ]
      }
    },
    "err": {
      "type": "Error",
      "message": "failed with status code 500",
      "stack": "Error: failed with status code 500\n    at onResFinished (/app/node_modules/pino-http/logger.js:115:39)\n    at ServerResponse.onResponseComplete (/app/node_modules/pino-http/logger.js:178:14)\n    at ServerResponse.emit (node:events:531:35)\n    at onFinish (node:_http_outgoing:1084:10)\n    at callback (node:internal/streams/writable:766:21)\n    at afterWrite (node:internal/streams/writable:710:5)\n    at afterWriteTick (node:internal/streams/writable:696:10)\n    at process.processTicksAndRejections (node:internal/process/task_queues:88:21)"
    },
    "responseTime": 131,
    "level": "info"
  },
  "tags": {
    "project": "694d97d3-76cc-4fac-a1e0-1c376221b722",
    "environment": "85b92c97-449a-42ec-9919-0be2d81e43b8",
    "service": "6c69ae7e-7a42-40a1-9cf7-45936d7e298c",
    "deployment": "4a9af843-682a-441f-ac8f-6b1d885ad2eb",
    "replica": "17b93d14-66ed-432c-8116-d59d52c896aa"
  },
  "timestamp": "2026-03-23T21:10:32.234628381Z"
}