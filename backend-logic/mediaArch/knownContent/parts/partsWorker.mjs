// CS-1 (PS-SAFE-API-906): THE ISOLATED PARTS WORKER.
// ============================================================================
// One child process per file (spawned by extractParts.js): untrusted PDFs,
// audio and video containers are parsed here, never in the API process. The
// parent bounds its time, memory (resident set, read from /proc) and output,
// and kills it at any limit. This process only extracts; it never scans,
// stores or sends anything.
//
//   argv: <kind: pdf|audio|video> <mime> <limits JSON>
//   stdin: the file's bytes
//   stdout: frames [u32 json length][json][u32 data length][data]
//     {type:"part", kind, index}  + a JPEG of one image part
//     {type:"done", counts}
//     {type:"refused", reason: "too_large_to_check" | "unsupported" | "invalid"}
//
// Every part is decoded and re-encoded to an RGB JPEG by sharp (flattened on
// white, long edge bounded), so the matchers and L2 always receive a plain
// image, never the file's own encoding.
import { createHash } from "node:crypto";
import sharp from "sharp";
import { decodeImageStream, embeddedFileCount, imageStreams } from "./pdfImageStreams.mjs";
import { isoImageCarriers, matroskaAttachments } from "./containerImages.mjs";

const [kind, mime, limitsJson] = process.argv.slice(2);
const limits = JSON.parse(limitsJson || "{}");
const sha = (b) => createHash("sha256").update(b).digest("hex");

class Refusal extends Error {
  constructor(reason) { super(reason); this.reason = reason; }
}
const tooLarge = () => new Refusal("too_large_to_check");

function frame(meta, data = Buffer.alloc(0)) {
  const json = Buffer.from(JSON.stringify(meta));
  const head = Buffer.alloc(4); head.writeUInt32BE(json.length);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  return new Promise((resolve) => { if (process.stdout.write(Buffer.concat([head, json, len, data]))) resolve(); else process.stdout.once("drain", resolve); });
}

const seen = new Set();
let emitted = 0;
async function emit(partKind, index, input, rawInfo = null) {
  let pipeline = rawInfo ? sharp(input, { raw: rawInfo, limitInputPixels: limits.maxImagePixels }) : sharp(input, { limitInputPixels: limits.maxImagePixels, failOn: "error" });
  const meta = rawInfo ? { width: rawInfo.width, height: rawInfo.height } : await pipeline.metadata();
  if (!meta.width || !meta.height) throw new Refusal("invalid");
  if (meta.width * meta.height > limits.maxImagePixels) throw tooLarge();
  // Tiny images (icons, rules) carry no picture; a page render still shows them in place.
  if (meta.width * meta.height < limits.minImagePixels) return;
  pipeline = pipeline.flatten({ background: "#ffffff" }).toColourspace("srgb")
    .resize({ width: limits.maxPartEdge, height: limits.maxPartEdge, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88, mozjpeg: false });
  const jpeg = await pipeline.toBuffer();
  const digest = sha(jpeg);
  if (seen.has(digest)) return;
  seen.add(digest);
  if ((emitted += 1) > limits.maxParts) throw tooLarge();
  await frame({ type: "part", kind: partKind, index }, jpeg);
}

async function readStdin() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > limits.maxInputBytes) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// FPDF page object types and bitmap formats (fpdf_edit.h).
const OBJ_IMAGE = 3, OBJ_FORM = 5;
const BITMAP_BPP = { 1: 1, 2: 3, 3: 4, 4: 4 };

function bitmapToRgba(module, bitmap) {
  const width = module._FPDFBitmap_GetWidth(bitmap);
  const height = module._FPDFBitmap_GetHeight(bitmap);
  const stride = module._FPDFBitmap_GetStride(bitmap);
  const format = module._FPDFBitmap_GetFormat(bitmap);
  const bpp = BITMAP_BPP[format];
  if (!bpp || !width || !height) return null;
  if (width * height > limits.maxImagePixels) throw tooLarge();
  const ptr = module._FPDFBitmap_GetBuffer(bitmap);
  const src = module.HEAPU8.subarray(ptr, ptr + stride * height);
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const s = y * stride + x * bpp, d = (y * width + x) * 4;
      if (bpp === 1) { out[d] = out[d + 1] = out[d + 2] = src[s]; out[d + 3] = 255; }
      else { out[d] = src[s + 2]; out[d + 1] = src[s + 1]; out[d + 2] = src[s]; out[d + 3] = format === 4 ? src[s + 3] : 255; }
    }
  }
  return { data: out, width, height };
}

function rawImageData(module, handle) {
  const size = module._FPDFImageObj_GetImageDataRaw(handle, 0, 0);
  if (!size) return null;
  const ptr = module.wasmExports.malloc(size);
  try {
    if (!module._FPDFImageObj_GetImageDataRaw(handle, ptr, size)) return null;
    return Buffer.from(module.HEAPU8.subarray(ptr, ptr + size));
  } finally { module.wasmExports.free(ptr); }
}

function pixelSize(module, handle) {
  const ptr = module.wasmExports.malloc(8);
  try {
    if (!module._FPDFImageObj_GetImagePixelSize(handle, ptr, ptr + 4)) return null;
    const view = Buffer.from(module.HEAPU8.subarray(ptr, ptr + 8));
    return { width: view.readUInt32LE(0), height: view.readUInt32LE(4) };
  } finally { module.wasmExports.free(ptr); }
}

async function pdfParts(bytes) {
  const { PDFiumLibrary } = await import("@hyzyla/pdfium");
  // Files carried inside the PDF are an archive: refused (the type list allows no archives).
  if (embeddedFileCount(bytes) > 0) throw new Refusal("unsupported");
  const streams = imageStreams(bytes);
  if (streams.length > limits.maxImageStreams) throw tooLarge();
  const library = await PDFiumLibrary.init();
  let document;
  try {
    try { document = await library.loadDocument(new Uint8Array(bytes)); }
    catch { throw new Refusal("invalid"); } // corrupt or password-protected: it can't be checked
    const module = document.module;
    if (module._FPDFDoc_GetAttachmentCount(document.documentIdx) > 0) throw new Refusal("unsupported");
    const pages = document.getPageCount();
    if (pages < 1) throw new Refusal("invalid");
    if (pages > limits.maxPages) throw tooLarge();
    const reached = new Set();
    let objects = 0, imageIndex = 0;
    const visitImage = async (handle) => {
      if ((objects += 1) > limits.maxImageObjects) throw tooLarge();
      const size = pixelSize(module, handle);
      if (size && size.width * size.height > limits.maxImagePixels) throw tooLarge();
      const raw = rawImageData(module, handle);
      if (raw) reached.add(sha(raw));
      const bitmap = module._FPDFImageObj_GetBitmap(handle);
      if (!bitmap) return; // an undecodable drawn image is caught by the stream sweep below
      try {
        const rgba = bitmapToRgba(module, bitmap);
        if (rgba) await emit("pdf_image", imageIndex++, rgba.data, { width: rgba.width, height: rgba.height, channels: 4 });
      } finally { module._FPDFBitmap_Destroy(bitmap); }
    };
    const walk = async (handle, depth) => {
      const type = module._FPDFPageObj_GetType(handle);
      if (type === OBJ_IMAGE) return visitImage(handle);
      if (type === OBJ_FORM && depth < 16) {
        const n = module._FPDFFormObj_CountObjects(handle);
        for (let i = 0; i < n; i += 1) await walk(module._FPDFFormObj_GetObject(handle, i), depth + 1);
      }
    };
    for (let i = 0; i < pages; i += 1) {
      const page = document.getPage(i);
      try {
        const pageIdx = page.pageIdx;
        const count = module._FPDFPage_CountObjects(pageIdx);
        for (let k = 0; k < count; k += 1) await walk(module._FPDFPage_GetObject(pageIdx, k), 0);
        // Annotation appearances can carry images too.
        const annots = module._FPDFPage_GetAnnotCount(pageIdx);
        for (let a = 0; a < annots; a += 1) {
          const annot = module._FPDFPage_GetAnnot(pageIdx, a);
          if (!annot) continue;
          try {
            const n = module._FPDFAnnot_GetObjectCount(annot);
            for (let k = 0; k < n; k += 1) await walk(module._FPDFAnnot_GetObject(annot, k), 0);
          } finally { module._FPDFPage_CloseAnnot(annot); }
        }
        // A stored page thumbnail is an image a viewer shows in its sidebar.
        const thumb = module._FPDFPage_GetThumbnailAsBitmap(pageIdx);
        if (thumb) {
          try {
            const rgba = bitmapToRgba(module, thumb);
            if (rgba) await emit("pdf_thumbnail", i, rgba.data, { width: rgba.width, height: rgba.height, channels: 4 });
          } finally { module._FPDFBitmap_Destroy(thumb); }
        }
        // The page as a viewer draws it.
        const { originalWidth: w, originalHeight: h } = page.getOriginalSize();
        let scale = Math.min(limits.renderScale, limits.maxPartEdge / Math.max(w, h, 1));
        if (w * h * scale * scale > limits.maxRenderPixels) scale = Math.sqrt(limits.maxRenderPixels / Math.max(w * h, 1));
        const rendered = await page.render({ scale, render: "bitmap" });
        await emit("pdf_page", i, Buffer.from(rendered.data), { width: rendered.width, height: rendered.height, channels: 4 });
      } finally { page.close(); }
    }
    // Every image stream in the file that no page drew: decoded here, or the PDF is refused.
    const trim = (b) => { let e = b.length; if (b[e - 1] === 0x0a) e -= 1; if (b[e - 1] === 0x0d) e -= 1; return b.subarray(0, e); };
    let swept = 0;
    for (const stream of streams) {
      if (stream.raw && (reached.has(sha(stream.raw)) || reached.has(sha(trim(stream.raw))))) continue;
      let decoded;
      try { decoded = decodeImageStream(stream, { maxPixels: limits.maxImagePixels, maxBytes: limits.maxDecodedBytes }); }
      catch (error) { if (error?.tooLarge || error?.code === "ERR_BUFFER_TOO_LARGE") throw tooLarge(); decoded = null; }
      if (!decoded) throw new Refusal("unsupported"); // an image that can't be checked
      if (decoded.encoded) await emit("pdf_stream", swept++, decoded.encoded);
      else await emit("pdf_stream", swept++, decoded.raw, { width: decoded.width, height: decoded.height, channels: decoded.channels });
    }
    return { pages, imageObjects: objects, imageStreams: streams.length, swept };
  } finally {
    try { document?.destroy(); } catch { /* the process ends */ }
    try { library.destroy(); } catch { /* the process ends */ }
  }
}

async function emitPictures(pictures, partKind) {
  if (pictures.length > limits.maxPictures) throw tooLarge();
  let i = 0;
  for (const picture of pictures) {
    try { await emit(partKind, i++, Buffer.from(picture)); }
    catch (error) { if (error instanceof Refusal) throw error; throw new Refusal("unsupported"); } // a picture that isn't a decodable image
  }
  return { pictures: pictures.length };
}

async function audioPictures(bytes) {
  const { parseBuffer } = await import("music-metadata");
  let meta;
  try { meta = await parseBuffer(bytes, { mimeType: mime, size: bytes.length }, { skipCovers: false, duration: false }); }
  catch { throw new Refusal("invalid"); }
  // ID3 encapsulated objects (GEOB) can carry any file: refused.
  for (const tags of Object.values(meta?.native || {})) {
    for (const tag of tags || []) if (tag?.id === "GEOB" || tag?.id === "GEO") throw new Refusal("unsupported");
  }
  return emitPictures((meta?.common?.picture || []).map((p) => p.data), "audio_artwork");
}

async function videoPictures(bytes) {
  if (mime === "video/webm") {
    const { attachments, malformed } = matroskaAttachments(bytes);
    if (malformed) throw new Refusal("invalid");
    // Image attachments are scanned; any other attachment (a font, an archive, a disguised image) is refused.
    if (attachments.some((a) => !String(a.mediaType || "").startsWith("image/") || !a.data)) throw new Refusal("unsupported");
    return emitPictures(attachments.map((a) => a.data), "video_cover");
  }
  const { pictures, stillImageBoxes, malformed } = isoImageCarriers(bytes);
  if (malformed) throw new Refusal("invalid");
  if (stillImageBoxes.length) throw new Refusal("unsupported");
  return emitPictures(pictures, "video_cover");
}

async function main() {
  try {
    const bytes = await readStdin();
    const counts = kind === "pdf" ? await pdfParts(bytes)
      : kind === "audio" ? await audioPictures(bytes)
        : kind === "video" ? await videoPictures(bytes)
          : (() => { throw new Refusal("unsupported"); })();
    await frame({ type: "done", counts, parts: emitted });
  } catch (error) {
    const reason = error instanceof Refusal ? error.reason
      : /pixel limit|Input image exceeds/i.test(String(error?.message || "")) ? "too_large_to_check" : "invalid";
    await frame({ type: "refused", reason });
  }
  process.exitCode = 0;
}

await main();
