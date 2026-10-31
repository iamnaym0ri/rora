// CS-1 (PS-SAFE-API-906): EVERY image stream a PDF file carries, read from its
// raw bytes, and a decoder for the common encodings.
// ============================================================================
// PDFium reaches the images a page draws (its content, nested forms and
// annotation appearances). An image stream can also sit in a file without any
// page drawing it (unused resources, patterns, Type 3 glyphs, soft masks, an
// object an incremental update replaced). Tools extract those too, so the scan
// must see them. Image XObjects are always stream objects, and a stream can't
// live inside a compressed object stream, so every image dictionary is in the
// file body as plain syntax: this module walks every `N G obj` in the bytes
// (earlier revisions included), parses the dictionary, and keeps each stream
// whose /Subtype is /Image.
//
// The worker scans an image here only when PDFium did not already reach it
// (matched by its raw stream bytes). Anything it can't decode makes the whole
// PDF refused: an image that can't be checked is never delivered.
//
// Runs only inside the isolated parts worker. Pure JavaScript (node:zlib).
import { inflateSync } from "node:zlib";

const WS = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIM = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);
const MAX_DEPTH = 32;

export class PdfSyntaxError extends Error {}

/** A minimal PDF object lexer: names (#xx escapes), numbers, strings, arrays, dictionaries, references. */
class Lexer {
  constructor(bytes, pos) { this.b = bytes; this.p = pos; }
  skip() {
    for (;;) {
      const c = this.b[this.p];
      if (c === undefined) return;
      if (WS.has(c)) { this.p += 1; continue; }
      if (c === 0x25) { while (this.p < this.b.length && this.b[this.p] !== 0x0a && this.b[this.p] !== 0x0d) this.p += 1; continue; }
      return;
    }
  }
  regular() {
    const start = this.p;
    while (this.p < this.b.length && !WS.has(this.b[this.p]) && !DELIM.has(this.b[this.p])) this.p += 1;
    return this.b.toString("latin1", start, this.p);
  }
  name() {
    this.p += 1;
    const raw = this.regular();
    return { name: raw.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) };
  }
  literal() {
    let depth = 0;
    const out = [];
    for (;;) {
      const c = this.b[this.p];
      if (c === undefined) throw new PdfSyntaxError("unterminated string");
      this.p += 1;
      if (c === 0x5c) { out.push(this.b[this.p]); this.p += 1; continue; }
      if (c === 0x28) { depth += 1; if (depth === 1) continue; }
      if (c === 0x29) { depth -= 1; if (depth === 0) return { string: Buffer.from(out) }; }
      out.push(c);
    }
  }
  hex() {
    this.p += 1;
    const start = this.p;
    while (this.p < this.b.length && this.b[this.p] !== 0x3e) this.p += 1;
    const text = this.b.toString("latin1", start, this.p).replace(/[^0-9a-fA-F]/g, "");
    this.p += 1;
    return { string: Buffer.from(text.length % 2 ? `${text}0` : text, "hex") };
  }
  value(depth = 0) {
    if (depth > MAX_DEPTH) throw new PdfSyntaxError("nesting too deep");
    this.skip();
    const c = this.b[this.p];
    if (c === undefined) throw new PdfSyntaxError("unexpected end");
    if (c === 0x3c && this.b[this.p + 1] === 0x3c) return this.dict(depth);
    if (c === 0x3c) return this.hex();
    if (c === 0x28) return this.literal();
    if (c === 0x5b) {
      this.p += 1;
      const items = [];
      for (;;) {
        this.skip();
        if (this.b[this.p] === 0x5d) { this.p += 1; return { array: items }; }
        items.push(this.value(depth + 1));
      }
    }
    if (c === 0x2f) return this.name();
    if (DELIM.has(c)) { this.p += 1; return { keyword: String.fromCharCode(c) }; }
    const token = this.regular();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(token)) {
      // "N G R" is a reference.
      if (/^\d+$/.test(token)) {
        const save = this.p;
        this.skip();
        const generation = this.regular();
        this.skip();
        if (/^\d+$/.test(generation) && this.b[this.p] === 0x52 && (this.p + 1 >= this.b.length || WS.has(this.b[this.p + 1]) || DELIM.has(this.b[this.p + 1]))) {
          this.p += 1;
          return { ref: `${Number(token)} ${Number(generation)}` };
        }
        this.p = save;
      }
      return { number: Number(token) };
    }
    if (!token) throw new PdfSyntaxError("empty token");
    return { keyword: token };
  }
  dict(depth) {
    this.p += 2;
    const entries = new Map();
    for (;;) {
      this.skip();
      if (this.b[this.p] === 0x3e && this.b[this.p + 1] === 0x3e) { this.p += 2; return { dict: entries }; }
      if (this.b[this.p] !== 0x2f) throw new PdfSyntaxError("dictionary key expected");
      const key = this.name().name;
      entries.set(key, this.value(depth + 1));
    }
  }
}

const nameOf = (v) => (v && typeof v.name === "string" ? v.name : null);
const numberOf = (v) => (v && typeof v.number === "number" ? v.number : null);

/**
 * Every object definition in the bytes: Map "N G" → [{ value, streamStart, streamEnd }]
 * (all occurrences, oldest first). Objects that don't parse are skipped.
 */
function objectDefinitions(bytes) {
  const text = bytes.toString("latin1");
  const re = /(\d{1,10})\s+(\d{1,5})\s+obj\b/g;
  const out = [];
  let m;
  while ((m = re.exec(text))) {
    const lexer = new Lexer(bytes, m.index + m[0].length);
    let value;
    try { value = lexer.value(); } catch { continue; }
    const entry = { ref: `${Number(m[1])} ${Number(m[2])}`, value, at: m.index, streamStart: null };
    if (value.dict) {
      lexer.skip();
      if (bytes.toString("latin1", lexer.p, lexer.p + 6) === "stream") {
        let p = lexer.p + 6;
        if (bytes[p] === 0x0d && bytes[p + 1] === 0x0a) p += 2;
        else if (bytes[p] === 0x0a || bytes[p] === 0x0d) p += 1;
        entry.streamStart = p;
      }
    }
    out.push(entry);
  }
  return out;
}

function streamBytes(bytes, entry, byRef) {
  const length = entry.value.dict.get("Length");
  let n = numberOf(length);
  if (n == null && length?.ref) {
    const target = byRef.get(length.ref);
    n = numberOf(target?.value);
  }
  const start = entry.streamStart;
  if (Number.isInteger(n) && n >= 0 && start + n <= bytes.length) {
    const after = bytes.toString("latin1", start + n, Math.min(bytes.length, start + n + 12));
    if (/^\s*endstream/.test(after)) return bytes.subarray(start, start + n);
  }
  // A wrong /Length: up to the next "endstream", without the end-of-line before it.
  const end = bytes.indexOf("endstream", start, "latin1");
  if (end < 0) return null;
  let stop = end;
  if (bytes[stop - 1] === 0x0a) stop -= 1;
  if (bytes[stop - 1] === 0x0d) stop -= 1;
  return bytes.subarray(start, stop);
}

const UNRESOLVED = Object.freeze({ unresolved: true });
const MAX_REF_CHAIN = 8;

/** Follow "N G R" to its value (a chain of references included); UNRESOLVED when it can't be followed. */
function resolveRef(value, byRef) {
  let v = value;
  const seen = new Set();
  for (let i = 0; v?.ref; i += 1) {
    if (i >= MAX_REF_CHAIN || seen.has(v.ref)) return UNRESOLVED;
    seen.add(v.ref);
    const target = byRef.get(v.ref);
    if (!target) return UNRESOLVED;
    v = target.value;
  }
  return v;
}

/**
 * PS-SWEEP review R1 (iMac #1500): an image dictionary may hold ANY value indirectly ("/Subtype 6 0 R",
 * "/Width 7 0 R", "/Filter [8 0 R]", "/DecodeParms 9 0 R"). Every key the decoder reads is resolved
 * here, arrays and DecodeParms dictionaries one level deep. ColorSpace keeps its references:
 * colorChannels resolves those itself, and an ICCBased colour space needs its stream reference.
 */
function resolvedImageDict(dict, byRef) {
  const out = new Map();
  for (const [key, value] of dict) {
    if (key === "ColorSpace" || key === "CS" || key === "Length") { out.set(key, value); continue; }
    let v = resolveRef(value, byRef);
    if (v?.array) v = { array: v.array.map((item) => { const r = resolveRef(item, byRef); return r?.dict ? { dict: new Map([...r.dict].map(([k, x]) => [k, resolveRef(x, byRef)])) } : r; }) };
    else if (v?.dict) v = { dict: new Map([...v.dict].map(([k, x]) => [k, resolveRef(x, byRef)])) };
    out.set(key, v);
  }
  return out;
}

/**
 * Every image stream in the file: [{ ref, dict, raw }] (every revision; a
 * stream whose bytes can't be located is reported with raw null). A stream
 * whose /Subtype is a reference that can't be followed is reported too, with
 * raw null and `unresolved: true`: the worker can't establish what it is, so the
 * whole PDF is refused rather than an image going unscanned (review R1).
 */
export function imageStreams(bytes) {
  const defs = objectDefinitions(bytes);
  const byRef = new Map();
  for (const d of defs) byRef.set(d.ref, d); // the latest definition of each reference
  const resolve = (ref) => byRef.get(ref)?.value ?? null;
  const images = [];
  for (const d of defs) {
    if (d.streamStart == null) continue;
    const subtype = resolveRef(d.value.dict.get("Subtype"), byRef);
    if (subtype === UNRESOLVED) {
      images.push({ ref: d.ref, dict: d.value.dict, raw: null, unresolved: true, resolve });
      continue;
    }
    if (nameOf(subtype) !== "Image") continue;
    images.push({ ref: d.ref, dict: resolvedImageDict(d.value.dict, byRef), raw: streamBytes(bytes, d, byRef), resolve });
  }
  return images;
}

// ─── Decoding ────────────────────────────────────────────────────────────────

const FILTER_ALIASES = Object.freeze({ Fl: "FlateDecode", AHx: "ASCIIHexDecode", A85: "ASCII85Decode", RL: "RunLengthDecode", DCT: "DCTDecode" });

function asArray(v) {
  if (v == null) return [];
  return v.array ? v.array : [v];
}

function asciiHex(data) {
  const text = data.toString("latin1").split(">")[0].replace(/[^0-9a-fA-F]/g, "");
  return Buffer.from(text.length % 2 ? `${text}0` : text, "hex");
}

function ascii85(data) {
  const text = data.toString("latin1").replace(/\s+/g, "").replace(/^<~/, "").split("~>")[0];
  const out = [];
  let group = [];
  const flush = (count) => {
    let value = 0;
    for (let i = 0; i < 5; i += 1) value = value * 85 + (group[i] ?? 84);
    const bytes = [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
    out.push(...bytes.slice(0, count));
    group = [];
  };
  for (const ch of text) {
    if (ch === "z" && group.length === 0) { out.push(0, 0, 0, 0); continue; }
    const v = ch.charCodeAt(0) - 33;
    if (v < 0 || v > 84) throw new PdfSyntaxError("bad ascii85");
    group.push(v);
    if (group.length === 5) flush(4);
  }
  if (group.length) flush(group.length - 1);
  return Buffer.from(out);
}

function runLength(data) {
  const out = [];
  for (let i = 0; i < data.length;) {
    const n = data[i];
    if (n === 128) break;
    if (n < 128) { for (let k = 0; k <= n && i + 1 + k < data.length; k += 1) out.push(data[i + 1 + k]); i += n + 2; }
    else { const v = data[i + 1]; for (let k = 0; k < 257 - n; k += 1) out.push(v); i += 2; }
  }
  return Buffer.from(out);
}

function unpredict(data, parms) {
  const predictor = numberOf(parms?.get?.("Predictor")) ?? 1;
  if (predictor <= 1) return data;
  const colors = numberOf(parms.get("Colors")) ?? 1;
  const bpc = numberOf(parms.get("BitsPerComponent")) ?? 8;
  const columns = numberOf(parms.get("Columns")) ?? 1;
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8));
  const rowBytes = Math.ceil((colors * bpc * columns) / 8);
  if (predictor === 2) {
    if (bpc !== 8) throw new PdfSyntaxError("unsupported TIFF predictor");
    const out = Buffer.from(data);
    for (let r = 0; r + rowBytes <= out.length; r += rowBytes) for (let i = bpp; i < rowBytes; i += 1) out[r + i] = (out[r + i] + out[r + i - bpp]) & 255;
    return out;
  }
  // PNG predictors (10-15): each row starts with its filter type.
  const rows = Math.floor(data.length / (rowBytes + 1));
  const out = Buffer.alloc(rows * rowBytes);
  for (let r = 0; r < rows; r += 1) {
    const type = data[r * (rowBytes + 1)];
    const src = r * (rowBytes + 1) + 1;
    const dst = r * rowBytes;
    for (let i = 0; i < rowBytes; i += 1) {
      const x = data[src + i];
      const a = i >= bpp ? out[dst + i - bpp] : 0;
      const b = r > 0 ? out[dst - rowBytes + i] : 0;
      const c = r > 0 && i >= bpp ? out[dst - rowBytes + i - bpp] : 0;
      let v;
      if (type === 0) v = x;
      else if (type === 1) v = x + a;
      else if (type === 2) v = x + b;
      else if (type === 3) v = x + ((a + b) >> 1);
      else if (type === 4) { const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      else throw new PdfSyntaxError("bad PNG predictor");
      out[dst + i] = v & 255;
    }
  }
  return out;
}

/** Channels of a colour space, or null when it can't be decoded here. */
function colorChannels(cs, resolve, depth = 0) {
  if (depth > 4) return null;
  if (cs?.ref) return colorChannels(resolve(cs.ref), resolve, depth + 1);
  const name = nameOf(cs);
  if (name) {
    if (["DeviceGray", "CalGray", "G"].includes(name)) return { channels: 1, kind: "gray" };
    if (["DeviceRGB", "CalRGB", "RGB", "Lab"].includes(name)) return { channels: 3, kind: "rgb" };
    if (["DeviceCMYK", "CMYK"].includes(name)) return { channels: 4, kind: "cmyk" };
    return null;
  }
  const items = cs?.array;
  if (!items?.length) return null;
  const family = nameOf(items[0]);
  if (family === "ICCBased") {
    const stream = items[1]?.ref ? resolve(items[1].ref) : null;
    const n = numberOf(stream?.dict?.get("N"));
    return n === 1 ? { channels: 1, kind: "gray" } : n === 3 ? { channels: 3, kind: "rgb" } : n === 4 ? { channels: 4, kind: "cmyk" } : null;
  }
  if (family === "CalRGB" || family === "Lab") return { channels: 3, kind: "rgb" };
  if (family === "CalGray") return { channels: 1, kind: "gray" };
  if (family === "Separation") return { channels: 1, kind: "gray", invert: true };
  if (family === "Indexed" || family === "I") {
    const base = colorChannels(items[1], resolve, depth + 1);
    const hival = numberOf(items[2]);
    let lookup = items[3];
    if (lookup?.ref) lookup = resolve(lookup.ref);
    const table = lookup?.string || null;
    if (!base || base.kind === "cmyk" || hival == null || !table) return null;
    return { channels: 1, kind: "indexed", base, hival, table };
  }
  return null;
}

/**
 * Decode one image stream to something sharp can read:
 *   { encoded: Buffer }                        a JPEG (DCTDecode last)
 *   { raw: Buffer, width, height, channels }   8-bit pixels (1 or 3 channels)
 * or null when its encoding can't be decoded here (JPX, CCITT, JBIG2, LZW,
 * DeviceN...). Throws `too_large` when its pixels exceed `maxPixels`.
 */
export function decodeImageStream(image, { maxPixels, maxBytes }) {
  const { dict, raw, resolve } = image;
  if (!raw) return null;
  const width = numberOf(dict.get("Width")) ?? numberOf(dict.get("W"));
  const height = numberOf(dict.get("Height")) ?? numberOf(dict.get("H"));
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null;
  if (width * height > maxPixels) throw Object.assign(new PdfSyntaxError("image too large"), { tooLarge: true });
  const filters = asArray(dict.get("Filter") ?? dict.get("F")).map((f) => FILTER_ALIASES[nameOf(f)] || nameOf(f));
  const parmsList = asArray(dict.get("DecodeParms") ?? dict.get("DP"));
  let data = raw;
  for (let i = 0; i < filters.length; i += 1) {
    const filter = filters[i];
    const parms = parmsList[i]?.dict || null;
    if (filter === "DCTDecode") {
      if (i !== filters.length - 1) return null;
      return { encoded: data };
    }
    if (filter === "FlateDecode") data = unpredict(inflateSync(data, { maxOutputLength: maxBytes }), parms);
    else if (filter === "ASCIIHexDecode") data = asciiHex(data);
    else if (filter === "ASCII85Decode") data = ascii85(data);
    else if (filter === "RunLengthDecode") data = runLength(data);
    else return null;
  }
  const imageMask = dict.get("ImageMask")?.keyword === "true" || dict.get("IM")?.keyword === "true";
  const bpc = imageMask ? 1 : numberOf(dict.get("BitsPerComponent") ?? dict.get("BPC"));
  const space = imageMask ? { channels: 1, kind: "gray" } : colorChannels(dict.get("ColorSpace") ?? dict.get("CS") ?? { name: "DeviceGray" }, resolve);
  if (!space || ![1, 2, 4, 8, 16].includes(bpc)) return null;
  const rowBytes = Math.ceil((width * space.channels * bpc) / 8);
  if (data.length < rowBytes * height) return null;
  const decode = asArray(dict.get("Decode") ?? dict.get("D")).map(numberOf);
  const max = (1 << Math.min(bpc, 8)) - 1;
  const samples = Buffer.alloc(width * height * space.channels);
  for (let y = 0; y < height; y += 1) {
    for (let i = 0; i < width * space.channels; i += 1) {
      let v;
      if (bpc === 8) v = data[y * rowBytes + i];
      else if (bpc === 16) v = data[y * rowBytes + i * 2];
      else { const bit = i * bpc; v = (data[y * rowBytes + (bit >> 3)] >> (8 - bpc - (bit & 7))) & ((1 << bpc) - 1); }
      const ch = i % space.channels;
      const scale = bpc === 16 ? 255 : max;
      // /Decode maps each sample linearly (an inverted encoding shows as the viewer shows it).
      const lo = decode[ch * 2] ?? (imageMask ? 0 : 0);
      const hi = decode[ch * 2 + 1] ?? (imageMask ? 1 : space.kind === "indexed" ? max : 1);
      let out = space.kind === "indexed" ? lo + (v * (hi - lo)) / scale : (lo + (v / scale) * (hi - lo)) * 255;
      if (space.invert) out = 255 - out;
      samples[y * width * space.channels + i] = Math.max(0, Math.min(255, Math.round(out)));
    }
  }
  if (space.kind === "indexed") {
    const n = space.base.channels;
    const pixels = Buffer.alloc(width * height * n);
    for (let i = 0; i < width * height; i += 1) {
      const idx = Math.min(samples[i], space.hival);
      for (let k = 0; k < n; k += 1) pixels[i * n + k] = space.table[idx * n + k] ?? 0;
    }
    return { raw: pixels, width, height, channels: n };
  }
  if (space.kind === "cmyk") {
    const rgb = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i += 1) {
      const c = samples[i * 4], m = samples[i * 4 + 1], yy = samples[i * 4 + 2], k = samples[i * 4 + 3];
      rgb[i * 3] = 255 - Math.min(255, c + k);
      rgb[i * 3 + 1] = 255 - Math.min(255, m + k);
      rgb[i * 3 + 2] = 255 - Math.min(255, yy + k);
    }
    return { raw: rgb, width, height, channels: 3 };
  }
  return { raw: samples, width, height, channels: space.channels };
}

/** Embedded files: /EmbeddedFile streams or /Filespec dictionaries carrying /EF (a PDF used as an archive). */
export function embeddedFileCount(bytes) {
  let count = 0;
  for (const d of objectDefinitions(bytes)) {
    const dict = d.value?.dict;
    if (!dict) continue;
    if (nameOf(dict.get("Type")) === "EmbeddedFile" || dict.has("EF")) count += 1;
  }
  return count;
}

export const __test = Object.freeze({ Lexer, objectDefinitions, unpredict, ascii85, resolveRef, resolvedImageDict });
