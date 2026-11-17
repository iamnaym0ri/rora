// 2.2.19j J2 calibration: ONE re-encode with the decoder's pipeline (autoOrient, sRGB, single thread) and the given
// WebP options, without the decoder's 8 s limit; time, output size, and this process's peak resident memory.
import fs from 'node:fs'; import sharp from 'sharp';
sharp.cache(false); sharp.concurrency(1);
const [file, json] = process.argv.slice(2); const opts = JSON.parse(json);
const b = fs.readFileSync(file); const t0 = performance.now(); let out = null, err = null;
try { out = await sharp(b, { limitInputPixels: false }).autoOrient().withIccProfile('srgb').timeout({ seconds: 40 }).webp(opts).toBuffer(); } catch (e) { err = String(e?.message || e).slice(0, 80); }
const ms = Math.round(performance.now() - t0);
const hwm = Number(/VmHWM:\s+(\d+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))?.[1] || 0);
const m = await sharp(b, { limitInputPixels: false }).metadata();
console.log(JSON.stringify({ calib: true, file: file.split('/').pop(), mpx: +(m.width * m.height / 1e6).toFixed(1), inBytes: b.length, opts, ms, outBytes: out ? out.length : null, peakMiB: Math.round(hwm / 1024), err }));
