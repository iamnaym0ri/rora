// CS-1 (PS-SAFE-API-906): where a video container can carry a still image.
// ============================================================================
// Video frames are scanned whole by the known-content matchers; a container can
// also carry still images that are not frames. These walks read them out of
// the container's own structure (no metadata library decides what counts):
//
//   MP4 / MOV  every box is walked. Every metadata item under `ilst` (the
//              iTunes `covr` cover, QuickTime `mdta` artwork keys, any other
//              key) whose value is typed as an image (JPEG 13, PNG 14, BMP 27)
//              or starts with an image signature is returned as a picture to
//              scan. A box that stores still images elsewhere (QuickTime
//              previews and thumbnails, ISO item images: iloc/iinf/pitm) is
//              reported, so the upload is refused.
//   WebM/MKV   every AttachedFile is returned with its declared type and
//              bytes; the worker scans image attachments and refuses any
//              other (a font, an archive, a JPEG declared as something else).
//
// Runs only inside the isolated parts worker. Pure JavaScript.

const ISO_CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "udta", "ilst", "edts", "dinf", "meta", "covr", "moof", "traf", "mvex", "iprp", "ipco"]);
// Boxes that store still images other than the `covr` cover art.
const ISO_STILL_IMAGE_BOXES = new Set(["thmb", "pict", "PICT", "ptv ", "PRVW", "pnot", "iloc", "iinf", "pitm", "iref"]);

const IMAGE_TYPE_INDICATORS = new Set([13, 14, 27]);
/** True when bytes start like an image file (JPEG, PNG, GIF, WebP, BMP, TIFF, HEIF/AVIF). */
export function looksLikeImage(b) {
  if (!Buffer.isBuffer(b) || b.length < 12) return false;
  return (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    || b.readUInt32BE(0) === 0x89504e47
    || b.toString("latin1", 0, 4) === "GIF8"
    || (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP")
    || b.toString("latin1", 0, 2) === "BM"
    || b.toString("latin1", 0, 4) === "II*\0" || b.toString("latin1", 0, 4) === "MM\0*"
    || (b.toString("latin1", 4, 8) === "ftyp" && /^(heic|heix|mif1|msf1|avif|avis)$/.test(b.toString("latin1", 8, 12)));
}

/**
 * Walk an ISO base media file: { pictures: [Buffer], stillImageBoxes, malformed }.
 * pictures are the image values of every metadata item under `ilst`.
 */
export function isoImageCarriers(bytes, { maxBoxes = 200_000 } = {}) {
  const pictures = [];
  const stillImageBoxes = [];
  let boxes = 0;
  let malformed = false;
  const walk = (start, end, depth, parent) => {
    let p = start;
    while (p + 8 <= end) {
      if ((boxes += 1) > maxBoxes || depth > 16) { malformed = true; return; }
      let size = bytes.readUInt32BE(p);
      const type = bytes.toString("latin1", p + 4, p + 8);
      let header = 8;
      if (size === 1) {
        if (p + 16 > end) { malformed = true; return; }
        const wide = bytes.readBigUInt64BE(p + 8);
        if (wide > BigInt(end - p)) { malformed = true; return; }
        size = Number(wide);
        header = 16;
      } else if (size === 0) size = end - p;
      if (size < header || p + size > end) { malformed = true; return; }
      if (ISO_STILL_IMAGE_BOXES.has(type)) stillImageBoxes.push(type);
      if (type === "data" && parent === "ilst-item" && p + header + 8 <= p + size) {
        const indicator = bytes.readUInt32BE(p + header) & 0x00ffffff;
        const value = bytes.subarray(p + header + 8, p + size);
        if (IMAGE_TYPE_INDICATORS.has(indicator) || looksLikeImage(value)) pictures.push(value);
      }
      // Every child of `ilst` is one metadata item (any key) holding `data` values.
      if (parent === "ilst") { walk(p + header, p + size, depth + 1, "ilst-item"); p += size; continue; }
      if (ISO_CONTAINERS.has(type)) {
        let body = p + header;
        // `meta` is a full box in ISO files (4 bytes version/flags) and a plain container in QuickTime.
        if (type === "meta" && body + 8 <= p + size) {
          const next = bytes.toString("latin1", body + 4, body + 8);
          if (!/^[a-z0-9 ]{4}$/i.test(next) || next === "\0\0\0\0") body += 4;
          else if (bytes.readUInt32BE(body) === 0) body += 4;
        }
        walk(body, p + size, depth + 1, type);
      }
      p += size;
    }
  };
  walk(0, bytes.length, 0, null);
  return { pictures, stillImageBoxes, malformed };
}

// ─── Matroska / WebM (EBML) ─────────────────────────────────────────────────

function readVint(bytes, p, { keepMarker = false } = {}) {
  const first = bytes[p];
  if (first === undefined || first === 0) return null;
  let length = 1;
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length += 1;
  if (length > 8 || p + length > bytes.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  let allOnes = value === (0xff >> length);
  for (let i = 1; i < length; i += 1) {
    value = value * 256 + bytes[p + i];
    if (bytes[p + i] !== 0xff) allOnes = false;
  }
  return { value, length, unknown: !keepMarker && allOnes };
}

const SEGMENT = 0x18538067, ATTACHMENTS = 0x1941a469, ATTACHED_FILE = 0x61a7, FILE_MEDIA_TYPE = 0x4660, FILE_DATA = 0x465c, CLUSTER = 0x1f43b675;
// Segment-level IDs: the end of an unknown-size Cluster.
const SEGMENT_CHILDREN = new Set([0x114d9b74, 0x1549a966, 0x1654ae6b, CLUSTER, 0x1c53bb6b, ATTACHMENTS, 0x1043a770, 0x1254c367]);

/**
 * Every Matroska AttachedFile: { attachments: [{ mediaType, data }], malformed }.
 * Unknown-size Segments and Clusters (browser recordings) are walked by their children.
 */
export function matroskaAttachments(bytes, { maxElements = 2_000_000 } = {}) {
  const attachments = [];
  let elements = 0;
  let malformed = false;
  const element = (p) => {
    const id = readVint(bytes, p, { keepMarker: true });
    if (!id) return null;
    const size = readVint(bytes, p + id.length);
    if (!size) return null;
    return { id: id.value, start: p, dataStart: p + id.length + size.length, size: size.unknown ? null : size.value };
  };
  const readAttachment = (start, end) => {
    let mediaType = null, data = null, p = start;
    while (p < end) {
      const e = element(p);
      if (!e || e.size == null || e.dataStart + e.size > end) { malformed = true; return; }
      if (e.id === FILE_MEDIA_TYPE) mediaType = bytes.toString("latin1", e.dataStart, e.dataStart + e.size).replace(/\0+$/, "").toLowerCase();
      if (e.id === FILE_DATA) data = bytes.subarray(e.dataStart, e.dataStart + e.size);
      p = e.dataStart + e.size;
    }
    attachments.push({ mediaType, data });
  };
  const walkLevel = (start, end, segmentLevel) => {
    let p = start;
    while (p < end) {
      if ((elements += 1) > maxElements) { malformed = true; return; }
      const e = element(p);
      if (!e) { malformed = true; return; }
      if (e.size == null) {
        if (e.id === SEGMENT) { walkLevel(e.dataStart, end, true); return; }
        if (segmentLevel && e.id === CLUSTER) {
          // An unknown-size Cluster ends at the next Segment-level element.
          let q = e.dataStart;
          while (q < end) {
            const child = element(q);
            if (!child) { malformed = true; return; }
            if (SEGMENT_CHILDREN.has(child.id)) break;
            if (child.size == null || child.dataStart + child.size > end) { malformed = true; return; }
            q = child.dataStart + child.size;
          }
          p = q;
          continue;
        }
        malformed = true;
        return;
      }
      if (e.dataStart + e.size > end) { malformed = true; return; }
      if (e.id === SEGMENT) walkLevel(e.dataStart, e.dataStart + e.size, true);
      else if (segmentLevel && e.id === ATTACHMENTS) {
        let q = e.dataStart;
        const stop = e.dataStart + e.size;
        while (q < stop) {
          const child = element(q);
          if (!child || child.size == null || child.dataStart + child.size > stop) { malformed = true; return; }
          if (child.id === ATTACHED_FILE) readAttachment(child.dataStart, child.dataStart + child.size);
          q = child.dataStart + child.size;
        }
      }
      p = e.dataStart + e.size;
    }
  };
  walkLevel(0, bytes.length, false);
  return { attachments, malformed };
}

export const __test = Object.freeze({ readVint });
