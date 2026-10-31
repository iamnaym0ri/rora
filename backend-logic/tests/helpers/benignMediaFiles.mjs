// CS-1 (PS-SAFE-API-906) test files: benign generated media only (solid colour
// squares and shapes). Never a photo, never anything depicting a person.
//
//   pdf({ ... })        a hand-built PDF with chosen image placements
//   mp3WithArtwork()    an MPEG audio frame behind an ID3v2.3 APIC picture
//   wavWithArtwork()    a RIFF/WAVE file with an `id3 ` chunk carrying APIC
//   oggWithArtwork()    an Ogg Vorbis header with METADATA_BLOCK_PICTURE
//   mp4WithCover()      an ISO file whose moov/udta/meta/ilst carries `covr`
//   webmWithAttachment() a WebM header with one Matroska AttachedFile
import { deflateSync } from "node:zlib";
import sharp from "sharp";

export const square = (rgb, size = 64) => sharp({ create: { width: size, height: size, channels: 3, background: rgb } }).jpeg({ quality: 90 }).toBuffer();
export const squarePng = (rgb, size = 64) => sharp({ create: { width: size, height: size, channels: 3, background: rgb } }).png().toBuffer();
export const rawRgb = (rgb, width, height) => {
  const out = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) { out[i * 3] = rgb.r; out[i * 3 + 1] = rgb.g; out[i * 3 + 2] = rgb.b; }
  return out;
};

/** PNG-predicted (Up filter) Flate data for raw RGB rows. */
export function pngPredicted(raw, width, channels = 3) {
  const row = width * channels;
  const rows = raw.length / row;
  const out = Buffer.alloc(rows * (row + 1));
  for (let r = 0; r < rows; r += 1) {
    out[r * (row + 1)] = 2; // Up
    for (let i = 0; i < row; i += 1) out[r * (row + 1) + 1 + i] = (raw[r * row + i] - (r ? raw[(r - 1) * row + i] : 0)) & 255;
  }
  return deflateSync(out);
}

/**
 * A PDF from object bodies (1-based; strings or {dict, stream}). Builds a
 * correct xref table. `objects[0]` must be the catalog.
 */
export function buildPdf(objects) {
  const parts = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  const offsets = [];
  let length = parts[0].length;
  objects.forEach((obj, i) => {
    offsets.push(length);
    const body = typeof obj === "string"
      ? Buffer.from(`${i + 1} 0 obj\n${obj}\nendobj\n`, "latin1")
      : Buffer.concat([Buffer.from(`${i + 1} 0 obj\n${obj.dict.replace("%LEN%", String(obj.stream.length))}\nstream\n`, "latin1"), obj.stream, Buffer.from("\nendstream\nendobj\n", "latin1")]);
    parts.push(body);
    length += body.length;
  });
  const xref = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`, "latin1"));
  return Buffer.concat(parts);
}

/**
 * A one-page benign PDF. Options:
 *   drawn:    JPEG drawn on the page (DCTDecode)
 *   flate:    an RGB image with a PNG predictor drawn on the page
 *   inForm:   a JPEG drawn inside a form XObject
 *   annot:    a JPEG inside an annotation appearance
 *   unused:   a JPEG present in the resources but never drawn
 *   unusedJpx: an image stream with an encoding this pipeline can't decode, never drawn
 *   unusedIndirect: { rgb, keys = ["Subtype"], missing = false } a JPEG never drawn whose dictionary holds the
 *             named keys (Subtype, Width, Height, Filter) as indirect references (review R1); `missing`
 *             points /Subtype at an object that doesn't exist
 *   embedded: an embedded file attachment
 *   pages:    number of pages (each blank but for the first)
 */
export async function pdf({ drawn = null, flate = null, inForm = null, annot = null, unused = null, unusedJpx = false, unusedIndirect = null, embedded = false, pages = 1 } = {}) {
  const objs = [];
  const add = (o) => { objs.push(o); return objs.length; };
  add("<< /Type /Catalog /Pages 2 0 R >>"); // 1
  add("PLACEHOLDER_PAGES"); // 2
  const xobjects = [];
  let content = "";
  if (drawn) {
    const jpeg = await square(drawn);
    const n = add({ dict: "<< /Type /XObject /Subtype /Image /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %LEN% >>", stream: jpeg });
    xobjects.push(`/Im1 ${n} 0 R`); content += "q 200 0 0 200 50 50 cm /Im1 Do Q\n";
  }
  if (flate) {
    const data = pngPredicted(rawRgb(flate, 40, 40), 40);
    const n = add({ dict: "<< /Type /XObject /Subtype /Image /Width 40 /Height 40 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns 40 >> /Length %LEN% >>", stream: data });
    xobjects.push(`/Im2 ${n} 0 R`); content += "q 120 0 0 120 300 300 cm /Im2 Do Q\n";
  }
  if (inForm) {
    const jpeg = await square(inForm);
    const img = add({ dict: "<< /Type /XObject /Subtype /Image /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %LEN% >>", stream: jpeg });
    const formBody = Buffer.from("q 100 0 0 100 0 0 cm /FI Do Q", "latin1");
    const form = add({ dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 100 100] /Resources << /XObject << /FI ${img} 0 R >> >> /Length %LEN% >>`, stream: formBody });
    xobjects.push(`/Fm1 ${form} 0 R`); content += "q 1 0 0 1 400 50 cm /Fm1 Do Q\n";
  }
  if (unused) {
    const jpeg = await square(unused);
    const n = add({ dict: "<< /Type /XObject /Subtype /Image /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %LEN% >>", stream: jpeg });
    xobjects.push(`/Unused ${n} 0 R`);
  }
  if (unusedIndirect) {
    const { rgb, keys = ["Subtype"], missing = false } = unusedIndirect;
    const jpeg = await square(rgb);
    const literal = { Subtype: "/Image", Width: "64", Height: "64", Filter: "/DCTDecode" };
    const value = {};
    for (const key of Object.keys(literal)) {
      if (key === "Subtype" && missing) { value[key] = "999 0 R"; continue; }
      value[key] = keys.includes(key) ? `${add(literal[key])} 0 R` : literal[key];
    }
    const n = add({ dict: `<< /Type /XObject /Subtype ${value.Subtype} /Width ${value.Width} /Height ${value.Height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ${value.Filter} /Length %LEN% >>`, stream: jpeg });
    xobjects.push(`/UnusedIndirect ${n} 0 R`);
  }
  if (unusedJpx) {
    const n = add({ dict: "<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /JPXDecode /Length %LEN% >>", stream: Buffer.from("not-a-jpx-stream-benign-fixture") });
    xobjects.push(`/Jpx ${n} 0 R`);
  }
  let annotRef = "";
  if (annot) {
    const jpeg = await square(annot);
    const img = add({ dict: "<< /Type /XObject /Subtype /Image /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %LEN% >>", stream: jpeg });
    const ap = add({ dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 80 80] /Resources << /XObject << /AI ${img} 0 R >> >> /Length %LEN% >>`, stream: Buffer.from("q 80 0 0 80 0 0 cm /AI Do Q", "latin1") });
    const a = add(`<< /Type /Annot /Subtype /Stamp /Rect [450 450 530 530] /AP << /N ${ap} 0 R >> /F 4 >>`);
    annotRef = ` /Annots [${a} 0 R]`;
  }
  let names = "";
  if (embedded) {
    const file = add({ dict: "<< /Type /EmbeddedFile /Length %LEN% >>", stream: Buffer.from("[sweep-test] benign attachment") });
    const spec = add(`<< /Type /Filespec /F (note.txt) /EF << /F ${file} 0 R >> >>`);
    names = ` /Names << /EmbeddedFiles << /Names [(note.txt) ${spec} 0 R] >> >>`;
  }
  if (names) objs[0] = `<< /Type /Catalog /Pages 2 0 R${names} >>`;
  const contents = add({ dict: "<< /Length %LEN% >>", stream: Buffer.from(content || " ", "latin1") });
  const pageRefs = [];
  pageRefs.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << ${xobjects.join(" ")} >> >> /Contents ${contents} 0 R${annotRef} >>`));
  for (let i = 1; i < pages; i += 1) {
    const blank = add({ dict: "<< /Length %LEN% >>", stream: Buffer.from(" ", "latin1") });
    pageRefs.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${blank} 0 R >>`));
  }
  objs[1] = `<< /Type /Pages /Kids [${pageRefs.map((r) => `${r} 0 R`).join(" ")}] /Count ${pageRefs.length} >>`;
  return buildPdf(objs);
}

const syncsafe = (n) => Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);
/** An ID3v2.3 tag with one APIC frame (front cover). */
export function id3WithPicture(jpeg, { geob = false } = {}) {
  const apicBody = Buffer.concat([Buffer.from([0]), Buffer.from("image/jpeg\0", "latin1"), Buffer.from([3]), Buffer.from("cover\0", "latin1"), jpeg]);
  const frame = (id, body) => { const h = Buffer.alloc(10); h.write(id, 0, "latin1"); h.writeUInt32BE(body.length, 4); return Buffer.concat([h, body]); };
  const frames = [frame("APIC", apicBody)];
  if (geob) frames.push(frame("GEOB", Buffer.concat([Buffer.from([0]), Buffer.from("application/octet-stream\0note.bin\0desc\0", "latin1"), Buffer.from("[sweep-test]")])));
  const body = Buffer.concat(frames);
  return Buffer.concat([Buffer.from("ID3", "latin1"), Buffer.from([3, 0, 0]), syncsafe(body.length), body]);
}
// One silent MPEG-1 Layer III frame (128 kbps, 44.1 kHz, 417 bytes), repeated.
const mp3Frames = (n = 8) => { const f = Buffer.alloc(417); f[0] = 0xff; f[1] = 0xfb; f[2] = 0x90; f[3] = 0x64; return Buffer.concat(Array.from({ length: n }, () => f)); };
export async function mp3WithArtwork(rgb = { r: 40, g: 120, b: 200 }, opts = {}) { return Buffer.concat([id3WithPicture(await square(rgb), opts), mp3Frames()]); }
export async function mp3Plain() { return mp3Frames(); }

export async function wavWithArtwork(rgb = { r: 200, g: 120, b: 40 }) {
  const fmt = Buffer.alloc(24); fmt.write("fmt ", 0, "latin1"); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10); fmt.writeUInt32LE(8000, 12); fmt.writeUInt32LE(8000, 16); fmt.writeUInt16LE(1, 20); fmt.writeUInt16LE(8, 22);
  const samples = Buffer.alloc(800, 128);
  const data = Buffer.concat([Buffer.from("data", "latin1"), Buffer.alloc(4), samples]); data.writeUInt32LE(samples.length, 4);
  let tag = id3WithPicture(await square(rgb));
  if (tag.length % 2) tag = Buffer.concat([tag, Buffer.alloc(1)]);
  const id3 = Buffer.concat([Buffer.from("id3 ", "latin1"), Buffer.alloc(4), tag]); id3.writeUInt32LE(tag.length, 4);
  const body = Buffer.concat([Buffer.from("WAVE", "latin1"), fmt, data, id3]);
  const riff = Buffer.concat([Buffer.from("RIFF", "latin1"), Buffer.alloc(4), body]); riff.writeUInt32LE(body.length, 4);
  return riff;
}

// ─── Ogg Vorbis with METADATA_BLOCK_PICTURE ─────────────────────────────────
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i += 1) { let r = i << 24; for (let k = 0; k < 8; k += 1) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; t[i] = r >>> 0; } return t; })();
function oggCrc(buf) { let crc = 0; for (const b of buf) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ b) & 0xff]) >>> 0; return crc; }
function oggPage(packet, { seq, flags = 0, granule = 0n }) {
  const segs = []; let n = packet.length; while (n >= 255) { segs.push(255); n -= 255; } segs.push(n);
  const head = Buffer.alloc(27 + segs.length);
  head.write("OggS", 0, "latin1"); head[4] = 0; head[5] = flags; head.writeBigInt64LE(granule, 6); head.writeUInt32LE(0x5eed, 14); head.writeUInt32LE(seq, 18); head[26] = segs.length;
  segs.forEach((s, i) => { head[27 + i] = s; });
  const page = Buffer.concat([head, packet]);
  page.writeUInt32LE(oggCrc(page), 22);
  return page;
}
export async function oggWithArtwork(rgb = { r: 60, g: 200, b: 90 }) {
  const ident = Buffer.alloc(30); ident[0] = 1; ident.write("vorbis", 1, "latin1"); ident.writeUInt32LE(0, 7); ident[11] = 1; ident.writeUInt32LE(8000, 12); ident.writeUInt32LE(0, 16); ident.writeUInt32LE(64000, 20); ident.writeUInt32LE(0, 24); ident[28] = 0xb8; ident[29] = 1;
  const jpeg = await square(rgb);
  const pic = Buffer.alloc(32 + 10 + 5 + jpeg.length);
  let o = 0; const u32 = (v) => { pic.writeUInt32BE(v, o); o += 4; };
  u32(3); u32(10); pic.write("image/jpeg", o, "latin1"); o += 10; u32(5); pic.write("cover", o, "latin1"); o += 5; u32(64); u32(64); u32(24); u32(0); u32(jpeg.length); jpeg.copy(pic, o);
  const comment = `METADATA_BLOCK_PICTURE=${pic.toString("base64")}`;
  const vendor = "sweep-test";
  const c = Buffer.alloc(7 + 4 + vendor.length + 4 + 4 + Buffer.byteLength(comment) + 1);
  let q = 0; c[q++] = 3; c.write("vorbis", q, "latin1"); q += 6; c.writeUInt32LE(vendor.length, q); q += 4; c.write(vendor, q, "latin1"); q += vendor.length;
  c.writeUInt32LE(1, q); q += 4; c.writeUInt32LE(Buffer.byteLength(comment), q); q += 4; c.write(comment, q, "utf8"); q += Buffer.byteLength(comment); c[q] = 1;
  return Buffer.concat([oggPage(ident, { seq: 0, flags: 2 }), oggPage(c, { seq: 1 })]);
}

// ─── ISO media with covr ────────────────────────────────────────────────────
const box = (type, ...payloads) => { const body = Buffer.concat(payloads); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
export async function mp4WithCover(rgb = { r: 220, g: 60, b: 160 }, { extraBox = null } = {}) {
  const jpeg = await square(rgb);
  const data = box("data", Buffer.from([0, 0, 0, 13, 0, 0, 0, 0]), jpeg);
  const ilst = box("ilst", box("covr", data));
  const hdlr = box("hdlr", Buffer.alloc(4), Buffer.alloc(4), Buffer.from("mdir", "latin1"), Buffer.from("appl", "latin1"), Buffer.alloc(9));
  const meta = box("meta", Buffer.alloc(4), hdlr, ilst);
  const mvhd = box("mvhd", Buffer.alloc(100));
  const udta = box("udta", meta, ...(extraBox ? [extraBox] : []));
  const ftyp = box("ftyp", Buffer.from("isom", "latin1"), Buffer.alloc(4), Buffer.from("isomiso2mp41", "latin1"));
  return Buffer.concat([ftyp, box("moov", mvhd, udta), box("mdat", Buffer.alloc(16))]);
}
export async function mp4Plain() {
  const ftyp = box("ftyp", Buffer.from("isom", "latin1"), Buffer.alloc(4), Buffer.from("isomiso2mp41", "latin1"));
  return Buffer.concat([ftyp, box("moov", box("mvhd", Buffer.alloc(100))), box("mdat", Buffer.alloc(16))]);
}
export const isoBox = box;

// ─── WebM (EBML) with one attachment ────────────────────────────────────────
const vintSize = (n) => { if (n < 0x7f) return Buffer.from([0x80 | n]); if (n < 0x3fff) return Buffer.from([0x40 | (n >> 8), n & 0xff]); const b = Buffer.alloc(4); b.writeUInt32BE(0x10000000 | n); return b; };
const idBytes = (id) => { const hex = id.toString(16); return Buffer.from(hex.length % 2 ? `0${hex}` : hex, "hex"); };
const el = (id, ...payloads) => { const body = Buffer.concat(payloads.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : p))); return Buffer.concat([idBytes(id), vintSize(body.length), body]); };
export async function webmWithAttachment({ mediaType = "image/jpeg", rgb = { r: 30, g: 30, b: 220 }, data = null } = {}) {
  const payload = data || await square(rgb);
  const header = el(0x1a45dfa3, el(0x4286, Buffer.from([1])), el(0x4282, "webm"));
  const attached = el(0x61a7, el(0x466e, "cover.jpg"), el(0x4660, mediaType), el(0x465c, payload), el(0x46ae, Buffer.from([1])));
  const segment = el(0x18538067, el(0x1549a966, el(0x2ad7b1, Buffer.from([0x0f, 0x42, 0x40]))), el(0x1941a469, attached));
  return Buffer.concat([header, segment]);
}
export async function webmPlain() {
  const header = el(0x1a45dfa3, el(0x4286, Buffer.from([1])), el(0x4282, "webm"));
  return Buffer.concat([header, el(0x18538067, el(0x1549a966, el(0x2ad7b1, Buffer.from([0x0f, 0x42, 0x40]))))]);
}
