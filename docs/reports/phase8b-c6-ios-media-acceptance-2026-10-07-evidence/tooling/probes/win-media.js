// Inspects the files the owner picked (held by win-arm.js) in the page: type, size,
// extension, SHA-256 prefix, and for MP4/MOV the ISO-BMFF boxes: brands, duration,
// per-track handler, codec, size and rotation. Images: decoded size. Nothing leaves the page
// except these fields.
const W = window.__win; if (!W) return {error: 'not armed'};
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const fourcc = (dv, p) => String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3));
const boxes = (dv, start, end, depth = 0, out = [], path = '') => {
  let p = start;
  while (p + 8 <= end) {
    let size = dv.getUint32(p); const type = fourcc(dv, p + 4); let hdr = 8;
    if (size === 1) { size = Number(dv.getBigUint64(p + 8)); hdr = 16; } else if (size === 0) size = end - p;
    if (size < hdr || p + size > end) break;
    out.push({type, start: p, size, hdr, path: path + '/' + type});
    if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts'].includes(type) && depth < 8) boxes(dv, p + hdr, p + size, depth + 1, out, path + '/' + type);
    p += size;
  }
  return out;
};
const iso = (dv, all) => {
  const r = {};
  const ftyp = all.find(b => b.type === 'ftyp');
  if (ftyp) { const s = ftyp.start + ftyp.hdr; r.majorBrand = fourcc(dv, s); r.compatible = []; for (let q = s + 8; q + 4 <= ftyp.start + ftyp.size; q += 4) r.compatible.push(fourcc(dv, q)); }
  const mvhd = all.find(b => b.path === '/moov/mvhd');
  if (mvhd) { const s = mvhd.start + mvhd.hdr; const v = dv.getUint8(s); const ts = v === 1 ? dv.getUint32(s + 20) : dv.getUint32(s + 12); const du = v === 1 ? Number(dv.getBigUint64(s + 24)) : dv.getUint32(s + 16); r.durationS = ts ? Math.round(du / ts * 1000) / 1000 : null; }
  r.moovBeforeMdat = (() => { const m = all.find(b => b.path === '/moov'), d = all.find(b => b.path === '/mdat'); return m && d ? m.start < d.start : null; })();
  r.tracks = [];
  for (const trak of all.filter(b => b.path === '/moov/trak')) {
    const inT = all.filter(b => b.start > trak.start && b.start < trak.start + trak.size);
    const t = {};
    const tkhd = inT.find(b => b.type === 'tkhd');
    if (tkhd) {
      const s = tkhd.start + tkhd.hdr; const v = dv.getUint8(s); const m = s + (v === 1 ? 52 : 40);
      const a = dv.getInt32(m) / 65536, b = dv.getInt32(m + 4) / 65536;
      t.rotation = Math.round(Math.atan2(b, a) * 180 / Math.PI);
      t.width = Math.round(dv.getUint32(m + 36) / 65536); t.height = Math.round(dv.getUint32(m + 40) / 65536);
    }
    const hdlr = inT.find(b => b.type === 'hdlr'); if (hdlr) t.handler = fourcc(dv, hdlr.start + hdlr.hdr + 8);
    const stsd = inT.find(b => b.type === 'stsd'); if (stsd) t.codec = fourcc(dv, stsd.start + stsd.hdr + 12);
    r.tracks.push(t);
  }
  return r;
};
const out = [];
for (const {at, file} of W.picked.slice(-6)) {
  const buf = await file.arrayBuffer();
  const digest = hex(await crypto.subtle.digest('SHA-256', buf));
  const item = {pickedAt: at, type: file.type, size: file.size, ext: (file.name.match(/\.[A-Za-z0-9]{1,5}$/) || [''])[0].toLowerCase(), nameChars: file.name.length, sha256Prefix: digest.slice(0, 12), matchesStuck779e7900: digest.startsWith('34c278783a3c')};
  if (/^video\//.test(file.type) || /\.(mov|mp4|m4v)$/i.test(file.name)) { try { const dv = new DataView(buf); item.isoBmff = iso(dv, boxes(dv, 0, dv.byteLength)); } catch (e) { item.parseError = String(e); } }
  else if (/^image\//.test(file.type)) { try { const bmp = await createImageBitmap(file); item.decoded = {width: bmp.width, height: bmp.height}; bmp.close?.(); } catch (e) { item.decodeError = String(e).slice(0, 80); } }
  out.push(item);
}
return {at: new Date().toISOString(), files: out};
