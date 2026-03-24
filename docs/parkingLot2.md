{
  "message": "request errored",
  "severity": "info",
  "attributes": {
    "time": "2026-03-23T23:32:10.196Z",
    "service": "rora-backend",
    "req": {
      "id": 1942,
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
        "cookie": "XSRF-TOKEN=A4N0jQ9FASIvIKPReeYZAsQZJgAHtjPQJi5E5piBtlY; connect.sid=s%3AKPGipezrtxXeJ43ig_peSBAE1nysQAIA.jADHtr6IUO7DFirXAsZS5Qj%2Fateuoqt4FoexaI1dWhE",
        "origin": "https://rorasocial.com",
        "priority": "u=0",
        "referer": "https://rorasocial.com/",
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-site",
        "sec-gpc": "1",
        "te": "trailers",
        "x-csrf-token": "A4N0jQ9FASIvIKPReeYZAsQZJgAHtjPQJi5E5piBtlY",
        "x-forwarded-for": "172.56.25.120",
        "x-forwarded-host": "api.rorasocial.com",
        "x-forwarded-proto": "https",
        "x-railway-edge": "railway/us-east4-eqdc4a",
        "x-railway-request-id": "ppqvgNiFQH2_Dq1Zo3UVLg",
        "x-real-ip": "172.56.25.120",
        "x-request-start": "1774308729993",
        "x-requested-with": "XMLHttpRequest"
      },
      "remoteAddress": "100.64.0.12",
      "remotePort": 62516
    },
    "requestId": "20c48d94-1ad4-46e7-8ac0-f710e243a9bc",
    "res": {
      "statusCode": 500,
      "headers": {
        "x-request-id": "20c48d94-1ad4-46e7-8ac0-f710e243a9bc",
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
          "connect.sid=s%3AKPGipezrtxXeJ43ig_peSBAE1nysQAIA.jADHtr6IUO7DFirXAsZS5Qj%2Fateuoqt4FoexaI1dWhE; Path=/; Expires=Tue, 24 Mar 2026 23:32:10 GMT; HttpOnly; Secure; SameSite=None"
        ]
      }
    },
    "err": {
      "type": "Error",
      "message": "failed with status code 500",
      "stack": "Error: failed with status code 500\n    at onResFinished (/app/node_modules/pino-http/logger.js:115:39)\n    at ServerResponse.onResponseComplete (/app/node_modules/pino-http/logger.js:178:14)\n    at ServerResponse.emit (node:events:531:35)\n    at onFinish (node:_http_outgoing:1084:10)\n    at callback (node:internal/streams/writable:766:21)\n    at afterWrite (node:internal/streams/writable:710:5)\n    at afterWriteTick (node:internal/streams/writable:696:10)\n    at process.processTicksAndRejections (node:internal/process/task_queues:88:21)"
    },
    "responseTime": 112,
    "level": "info"
  },
  "tags": {
    "project": "694d97d3-76cc-4fac-a1e0-1c376221b722",
    "environment": "85b92c97-449a-42ec-9919-0be2d81e43b8",
    "service": "6c69ae7e-7a42-40a1-9cf7-45936d7e298c",
    "deployment": "632468bd-f532-4db8-afb8-6dbb1d70d471",
    "replica": "af93560b-0023-438c-adba-ff9b2167171d"
  },
  "timestamp": "2026-03-23T23:32:10.320159936Z"
}

/*frontend console error log*/
XHR
POST
https://api.rorasocial.com/rora/main/feed/share
[HTTP/2 500  189ms]