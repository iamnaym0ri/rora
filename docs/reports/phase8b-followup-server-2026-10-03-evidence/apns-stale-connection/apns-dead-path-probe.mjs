// Dead-path probe: the first connection swallows everything; new connections answer 200.
// Runs the given adapter (old or new) twice: a send, then its retry.
import { createServer } from "node:http2";
import { generateKeyPairSync } from "node:crypto";
const adapterPath = process.argv[2];
const { sendApns, closeApnsSessions } = await import(adapterPath);
const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256", privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const config = { teamId: "ABCDE12345", keyId: "FGHIJ67890", topic: "com.rorasocial.trial", privateKey };
const payload = { visible: { title: "t", body: "b" }, threadId: "x", collapseId: "c", ttlSeconds: 60, data: {} };
const order = new Map(); let opened = 0;
const server = createServer();
server.on("stream", (stream) => {
  if (!order.has(stream.session)) order.set(stream.session, (opened += 1));
  if (order.get(stream.session) === 1) return;
  stream.respond({ ":status": 200 }); stream.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const endpoint = `http://127.0.0.1:${server.address().port}`;
const t0 = Date.now();
const first = await sendApns({ token: "2".repeat(64), payload, config, environment: "development", endpoint, requestTimeoutMs: 300 });
const retry = await sendApns({ token: "2".repeat(64), payload, config, environment: "development", endpoint, requestTimeoutMs: 300 });
console.log(JSON.stringify({ adapter: adapterPath.split("/").pop(), first: first.code || "accepted", retry: retry.accepted ? "accepted" : retry.code, connectionsOpened: opened, seconds: Math.round((Date.now() - t0) / 100) / 10 }));
closeApnsSessions(); server.close(); process.exit(0);
