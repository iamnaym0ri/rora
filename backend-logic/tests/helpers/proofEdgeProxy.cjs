// Stands in for Kong inside an isolated proof network: /rest/v1 → PostgREST,
// /storage/v1 → storage-api, prefix stripped as Kong does. Everything else is
// refused. No port is published; only containers on the network reach it.
const http = require("http");
const routes = { "/rest/v1": process.env.REST_UPSTREAM, "/storage/v1": process.env.STORAGE_UPSTREAM };
http.createServer((req, res) => {
  const prefix = Object.keys(routes).find((p) => req.url === p || req.url.startsWith(p + "/"));
  if (!prefix || !routes[prefix]) { res.statusCode = 404; return res.end("not routed"); }
  const target = new URL(routes[prefix] + req.url.slice(prefix.length));
  const out = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); });
  out.on("error", () => { if (!res.headersSent) res.statusCode = 502; res.end("upstream error"); });
  req.pipe(out);
}).listen(8000, "0.0.0.0");
