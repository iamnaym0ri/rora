// CS-1 (PS-SAFE-API-906): run the isolated parts worker on one file.
// ============================================================================
// Untrusted PDFs and media containers are parsed in a separate Node process
// (partsWorker.mjs), one at a time, with four waiting at most. This side
// bounds what the file can force:
//   time    the worker is killed at the limit;
//   memory  its resident set is read from /proc every 50 ms and it is killed
//           above the limit (where /proc is unreadable, time, output and the
//           worker's own page, image and pixel limits still bound it);
//   output  the parts it may return, in total bytes.
// A limit answers `too_large_to_check`; a file the worker can't parse answers
// `invalid`; one that carries something this pipeline can't check (an
// embedded file, an undecodable image) answers `unsupported`; a worker that
// can't start, or a queue that is full, answers `unavailable` (the upload is
// held, never delivered). Parts are returned only from a clean `done`.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PART_LIMITS } from "./scanPlan.js";

const WORKER = fileURLToPath(new URL("./partsWorker.mjs", import.meta.url));
const MAX_WAITING = 4;
let active = false;
const waiting = [];

async function acquire() {
  if (!active) { active = true; return; }
  if (waiting.length >= MAX_WAITING) throw Object.assign(new Error("parts worker busy"), { partsOutcome: "unavailable" });
  await new Promise((resolve) => waiting.push(resolve));
}
function release() {
  const next = waiting.shift();
  if (next) next();
  else active = false;
}

async function residentBytes(pid) {
  const status = await readFile(`/proc/${pid}/status`, "utf8");
  const m = /VmRSS:\s+(\d+)\s+kB/.exec(status);
  return m ? Number(m[1]) * 1024 : null;
}

/** Parse the worker's frames: [u32 json][json][u32 data][data]... */
export function parseFrames(buffer) {
  const frames = [];
  let p = 0;
  while (p + 4 <= buffer.length) {
    const jsonLength = buffer.readUInt32BE(p);
    if (p + 4 + jsonLength + 4 > buffer.length) break;
    const meta = JSON.parse(buffer.toString("utf8", p + 4, p + 4 + jsonLength));
    const dataLength = buffer.readUInt32BE(p + 4 + jsonLength);
    const start = p + 8 + jsonLength;
    if (start + dataLength > buffer.length) break;
    frames.push({ meta, data: buffer.subarray(start, start + dataLength) });
    p = start + dataLength;
  }
  return { frames, complete: p === buffer.length };
}

/**
 * Extract the scannable images of one file.
 * kind: "pdf" | "audio" | "video". Resolves to
 *   { outcome: "parts", parts: [{ kind, index, bytes, mime: "image/jpeg", sha256 }], counts }
 *   { outcome: "too_large_to_check" | "invalid" | "unsupported" | "unavailable" }
 */
export async function extractParts({ bytes, kind, mime, limits = PART_LIMITS[kind], spawnImpl = spawn, rss = residentBytes, worker = WORKER } = {}) {
  if (!limits || !Buffer.isBuffer(bytes)) return { outcome: "unsupported" };
  if (bytes.length > limits.maxInputBytes) return { outcome: "too_large_to_check" };
  try { await acquire(); } catch { return { outcome: "unavailable" }; }
  try {
    return await new Promise((resolve) => {
      let child;
      try {
        child = spawnImpl(process.execPath, ["--max-old-space-size=384", worker, kind, mime, JSON.stringify(limits)],
          { stdio: ["pipe", "pipe", "ignore"], env: { PATH: process.env.PATH, LANG: "C.UTF-8" } });
      } catch {
        resolve({ outcome: "unavailable" });
        return;
      }
      const chunks = [];
      let size = 0, limited = null, settled = false;
      const finish = (result) => { if (!settled) { settled = true; clearTimeout(timer); clearInterval(watch); resolve(result); } };
      const stop = (reason) => { if (!limited) { limited = reason; try { child.kill("SIGKILL"); } catch { /* gone */ } } };
      const timer = setTimeout(() => stop("too_large_to_check"), limits.timeMs);
      const watch = setInterval(async () => {
        try { const used = await rss(child.pid); if (used != null && used > limits.maxRssBytes) stop("too_large_to_check"); } catch { /* /proc unreadable */ }
      }, 50);
      child.stdout.on("data", (chunk) => {
        if (limited) return;
        size += chunk.length;
        if (size > limits.maxOutputBytes) { stop("too_large_to_check"); return; }
        chunks.push(chunk);
      });
      child.on("error", () => { if (!limited) limited = "unavailable"; });
      child.stdin.on("error", () => { /* the worker stopped reading: decided at close */ });
      child.on("close", (code) => {
        if (limited) { finish({ outcome: limited }); return; }
        let parsed;
        try { parsed = parseFrames(Buffer.concat(chunks)); } catch { finish({ outcome: "invalid" }); return; }
        const last = parsed.frames.at(-1)?.meta;
        if (code !== 0 || !parsed.complete || !last) { finish({ outcome: "invalid" }); return; }
        if (last.type === "refused") { finish({ outcome: ["too_large_to_check", "unsupported", "invalid"].includes(last.reason) ? last.reason : "invalid" }); return; }
        if (last.type !== "done") { finish({ outcome: "invalid" }); return; }
        const parts = parsed.frames.filter((f) => f.meta?.type === "part").map((f) => ({
          kind: String(f.meta.kind), index: Number(f.meta.index), mime: "image/jpeg", bytes: Buffer.from(f.data),
          sha256: createHash("sha256").update(f.data).digest("hex"),
        }));
        if (parts.length !== Number(last.parts) || parts.length > limits.maxParts) { finish({ outcome: "invalid" }); return; }
        finish({ outcome: "parts", parts, counts: last.counts || {} });
      });
      child.stdin.end(bytes);
    });
  } finally {
    release();
  }
}
