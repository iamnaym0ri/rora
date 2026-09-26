import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const path = 'rora-frontend/src/main/lib/roraRealtimeClient.js';
const before = execFileSync('git', ['show', `2ac5e6267aa16ddc619fbdc7e5ae81ed191e1cfe:${path}`], { encoding: 'utf8' });
const after = readFileSync('src/main/lib/roraRealtimeClient.js', 'utf8');
async function exercise(code) {
  const sources = []; let subscriptionPosts = 0, resyncs = 0;
  globalThis.window = {};
  globalThis.__p6Axios = { post: async () => { subscriptionPosts++; return { data: { topics: [] } }; } };
  globalThis.EventSource = class {
    handlers = new Map(); closed = false;
    constructor() { sources.push(this); }
    addEventListener(name, handler) { this.handlers.set(name, handler); }
    close() { this.closed = true; }
    emit(name, payload) { this.handlers.get(name)?.({ data: JSON.stringify(payload) }); }
  };
  const transformed = code.replace('import axios from "../../axios.jsx";', 'const axios = globalThis.__p6Axios;')
    .replaceAll('import.meta.env', '({ VITE_RORA_REALTIME: "1", VITE_BACKEND_URL: "https://fixture.invalid" })');
  const client = await import(`data:text/javascript;base64,${Buffer.from(transformed).toString('base64')}`);
  const fetched = new Map(); let authoritative = [{ id: 1, text: 'before background' }];
  const subscription = client.subscribeRealtime('messages:fixture', event => {
    if (event.type === 'resync') { resyncs++; for (const item of authoritative) fetched.set(item.id, item); }
    if (event.type === 'event') fetched.set(event.data.id, event.data);
  });
  sources.at(-1).ready = true; sources.at(-1).emit('ready', { connectionId: 'fixture' });
  const start = performance.now();
  for (let i = 0; i < 25; i++) {
    client.resumeRealtime();
    if (!sources.at(-1).ready) { sources.at(-1).ready = true; sources.at(-1).emit('ready', { connectionId: 'fixture' }); }
  }
  const burst = { streamsConstructed: sources.length, resyncs, subscriptionPosts, elapsedMs: Number((performance.now() - start).toFixed(3)) };
  const retired = sources.at(-1);
  client.suspendRealtime();
  authoritative = [...authoritative, { id: 2, text: 'missed in background' }];
  client.resumeRealtime(); sources.at(-1).emit('ready', { connectionId: 'next' });
  sources.at(-1).emit('ev', { topic: 'messages:fixture', data: authoritative[1] });
  assert.deepEqual([...fetched.keys()], [1, 2], 'authoritative resync plus overlapping live row deduplicates by canonical ID');
  if (code === after) {
    retired.emit('ev', { topic: 'messages:fixture', data: { id: 99 } });
    assert.equal(fetched.has(99), false, 'retired stream cannot repopulate the list');
    assert.equal(sources.filter(source => !source.closed).length, 1);
  }
  subscription.unsubscribe(); client.closeRealtime();
  assert.equal(sources.filter(source => !source.closed).length, 0);
  return burst;
}
const result = { fixture: 'same semantic topic; 25 redundant foreground resumes; fake SSE, no network latency', before: await exercise(before), after: await exercise(after) };
assert.equal(result.before.streamsConstructed, 26); assert.equal(result.after.streamsConstructed, 1);
writeFileSync('/tmp/rora-p6-realtime-measurement.json', JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
