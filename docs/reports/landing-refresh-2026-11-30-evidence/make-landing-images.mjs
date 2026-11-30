// Landing refresh (#2929): every product image comes from the App Store screenshot set (official Rora account,
// 26-27 Nov 2026), cropped to the inner phone card and right-sized as WebP; plus the share image, favicons and the
// App Store QR. Writes rora-landing/public/{images,…} and src/lib/imageSizes.json. Deterministic for fixed inputs.
//   node make-landing-images.mjs <rora-landing dir>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire('C:/rw/main-b4/backend-logic/package.json');
const sharp = require('sharp');
const QRCode = createRequire('C:/rw/tmp-scripts/land/qr/package.json')('qrcode');

const landing = process.argv[2];
if (!landing) throw new Error('usage: make-landing-images.mjs <rora-landing dir>');
const SHOTS = '%USERPROFILE%/Downloads/rora-app-store-assets/iphone-large-1320x2868/';
const FEATURE = '%USERPROFILE%/rora-coordinator/refine/store/feature-graphic/final/';
const BADGE = 'C:/rw/tmp-scripts/land/badge/badge-black-en-us.svg';
const out = path.join(landing, 'public');
mkdirSync(path.join(out, 'images'), { recursive: true });
mkdirSync(path.join(out, 'badges'), { recursive: true });

// Inner phone card of each screenshot [file, left, top, right, bottom] (inclusive), found by cardbounds2.mjs.
const CARD = {
  '01': ['rora-01-every-niche.png', 163, 688, 1156, 2748],
  '02': ['rora-02-reading-room.png', 128, 598, 1191, 2718],
  '03': ['rora-03-gallery.png', 118, 598, 1201, 2718],
  '06': ['rora-06-a-different-you.png', 0, 0, 0, 0], // the "In the Aesthetic Verse" card; set below
  '08': ['rora-08-run-it.png', 128, 598, 1191, 2690],
  '09': ['rora-09-all-in-one-place.png', 128, 598, 1191, 2777],
};
CARD['06'] = ['rora-06-a-different-you.png', ...JSON.parse(process.env.CARD06 || '[57,732,640,1441]')];

const sizes = {};
async function card(key, { name, width, aspect, quality = 78 }) {
  const [file, l, t, r, b] = CARD[key];
  const w = r - l + 1;
  const h = aspect ? Math.min(b - t + 1, Math.round(w / aspect)) : b - t + 1;
  const target = path.join(out, 'images', `${name}.webp`);
  const info = await sharp(SHOTS + file)
    .extract({ left: l, top: t, width: w, height: h })
    .resize({ width })
    .webp({ quality, effort: 6, smartSubsample: true })
    .toFile(target);
  sizes[name] = [info.width, info.height];
  return info;
}

// Full screens for the dialogs (portrait, about 720 px wide = 2x the dialog width on a phone).
await card('01', { name: 'store-aesthetic-feed', width: 720 });
await card('02', { name: 'store-reader', width: 720 });
await card('03', { name: 'store-joined-feed', width: 720 });
await card('06', { name: 'store-aesthetic-you', width: 720 });
await card('08', { name: 'store-command-panel', width: 720 });
await card('09', { name: 'store-overview', width: 720 });
// The hero pieces: the top of a screen, cropped to its slot's shape, at 2x the desktop slot.
await card('02', { name: 'piece-reader', width: 508, aspect: 1.0 });
await card('03', { name: 'piece-feed', width: 824, aspect: 1.33 });
await card('01', { name: 'piece-phone', width: 484, aspect: 0.63 });

// Kept from before (no personal data): the Pexels portraits and the Aesthetic Explore phone screen.
for (const name of ['portrait-blue', 'portrait-alley', 'portrait-light', 'phone-explore']) {
  const meta = await sharp(path.join(out, 'images', `${name}.webp`)).metadata();
  sizes[name] = [meta.width, meta.height];
}
writeFileSync(path.join(landing, 'src', 'lib', 'imageSizes.json'), `${JSON.stringify(Object.fromEntries(Object.entries(sizes).sort()), null, 2)}\n`);

// Share image: the store feature graphic (pure black, the star, the slogan), unscaled, centred on 1200x630 black.
await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#000000' } })
  .composite([{ input: FEATURE + 'rora-feature-graphic-1024x500.png', left: 88, top: 65 }])
  .png({ compressionLevel: 9, palette: true })
  .toFile(path.join(out, 'og-image.png'));

// Favicons: the Verse Hub star on pure black. 32 px from a tight centre crop so the star reads; 180 px whole icon.
await sharp(FEATURE + 'rora-app-icon-512.png').extract({ left: 104, top: 104, width: 304, height: 304 }).resize(32, 32).png().toFile(path.join(out, 'favicon-32.png'));
await sharp(FEATURE + 'rora-app-icon-512.png').resize(180, 180).png().toFile(path.join(out, 'apple-touch-icon.png'));

// Apple's official badge, unaltered (Apple Marketing Tools, black, en-us).
copyFileSync(BADGE, path.join(out, 'badges', 'app-store-badge-black-en-us.svg'));

// QR to the App Store listing: dark modules on a white tile, 4-module quiet zone, static SVG.
const svg = await QRCode.toString('https://apps.apple.com/app/id6839752537', { type: 'svg', margin: 4, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
writeFileSync(path.join(out, 'badges', 'app-store-qr.svg'), svg);

console.log(JSON.stringify(sizes));
