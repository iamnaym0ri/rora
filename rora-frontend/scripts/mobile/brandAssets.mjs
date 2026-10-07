/**
 * Generate every native branding asset from Rora's own mark.
 *
 *   node scripts/mobile/brandAssets.mjs            # write them
 *   node scripts/mobile/brandAssets.mjs --check    # verify, write nothing
 *
 * ─── WHY THIS EXISTS ───────────────────────────────────────────────────────
 *
 * Every launcher icon and every splash image on both platforms was the stock
 * Capacitor template artwork — the blue X on a white grid that `npx cap add`
 * writes — and had been since the native projects were created. So was the
 * iOS 1024 app icon. None of it was a choice anybody made.
 *
 * The notification icon was worse, because it *looked* done: `ic_stat_rora`,
 * committed with the push work, tinted Rora rose, five correct densities. It
 * is a silhouette of the Capacitor logo. `notificationIcon.mjs` derives it
 * from `mipmap-<density>/ic_launcher_foreground.png`, and that file is the template's.
 * Its header explains the reasoning and states two premises: "there is no
 * vector of the Rora mark in this repo and no image library in the toolchain".
 * Both were true when it was written and neither is true now — `public/favi1.png`
 * is the mark at 1024x1024, and sharp is installed in the backend workspace.
 *
 * ─── THE SOURCE, AND HOW THE MARK IS LIFTED OUT OF IT ──────────────────────
 *
 * `public/favi1.png` is the four-point Rora star in a magenta-to-violet
 * gradient, inside a black circle, on a white field. Inside the circle every
 * pixel that is not pure black is star, so brightness (within a radius that
 * stops short of the circle's edge) is the alpha ramp. An earlier version
 * ramped on saturation; the gradient fades to near-black at two of the tips,
 * which have almost none, so those points were cut away and the star looked
 * squashed on the home screen (owner report, iPhone, 2026-10-01).
 *
 * The mark is turned a quarter turn anticlockwise to the orientation of the
 * Verse hub button (`src/assets/starr.png`): bright points at top and bottom,
 * the gradient running magenta to violet from left to right. The owner chose
 * that star for the app icon; this is the same artwork at full resolution.
 *
 * Nothing here is a redesign. The star keeps its own gradient, its own
 * proportions and its own black field; the only thing that changes is that the
 * circle becomes the square a launcher actually wants, so the white corners
 * stop being part of the icon.
 *
 * ─── THE LAUNCHER AND APP ICONS ────────────────────────────────────────────
 *
 * These draw the star as a vector instead: the outline and gradient the app's
 * start screen draws (startScreen.mjs STAR, fitted to the Verse hub button's
 * image), rendered at each icon's own pixel size, so every density gets clean
 * edges. And at the Verse hub button's size: the star spans ICON_STAR_SHARE of
 * the icon's visible face, centred. At 70% of the icon (iOS) and 90% of an
 * adaptive icon's visible face (Android) it reached the edges and looked
 * clipped on the home screen (owner, 2026-10-01: "it should literally be the
 * size of the one used in verse hub only cleaner, and at the center"). The
 * notification icon and the splash images still use the lifted mark.
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { STAR } from "./startScreen.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(here, "../..");
const ROOT = resolve(FRONTEND, "..");
const RES = resolve(FRONTEND, "android/app/src/main/res");
const IOS = resolve(FRONTEND, "ios/App/App/Assets.xcassets");
const SOURCE = resolve(FRONTEND, "public/favi1.png");

const check = process.argv.includes("--check");

// sharp lives in the backend workspace. This is a one-off asset generator whose
// output is committed, not a build step, so reaching across for it is better
// than adding an image library to the app's own dependency tree.
const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require(resolve(ROOT, "backend-logic/node_modules/sharp"));
} catch {
  console.error("sharp is not installed. Run `npm ci` in backend-logic/ first.");
  process.exit(1);
}

/** The mark's own field colour, taken from the source rather than chosen. */
const FIELD = { r: 0, g: 0, b: 0 };
/** Brightness at or below `LO` is field, from `HI` up is solid mark; between is the edge. */
const LO = 4;
const HI = 28;
/** The star stays within this fraction of the source's width from its centre; the circle's edge does not. */
const MARK_RADIUS = 0.40;
/**
 * How much of a launcher icon's visible face the star spans, tip to tip: the
 * Verse hub button's own proportion. In src/assets/starr.png the star is 32.4%
 * of the image's height; the dock covers its round button with that image and
 * scales it 1.5x (main.css .main-dock-star-icon), so the star spans 48.7% of
 * the button.
 */
const ICON_STAR_SHARE = 0.487;
/** An adaptive icon shows the middle 72dp of its 108dp layers. */
const ADAPTIVE_VISIBLE = 72 / 108;

/**
 * Lift the mark out of the source as a tightly-cropped RGBA image: original
 * colour, alpha ramped by brightness inside the circle, turned to the Verse hub
 * orientation. Returned at its natural bounding box so every consumer can scale
 * it to whatever it needs.
 */
async function extractMark() {
  const { data, info } = await sharp(SOURCE).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const rgba = Buffer.alloc(width * height * 4);
  let minX = width, minY = height, maxX = -1, maxY = -1;
  const centreX = width / 2, centreY = height / 2, radius = MARK_RADIUS * width;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * channels;
      const dst = (y * width + x) * 4;
      const r = data[src], g = data[src + 1], b = data[src + 2];
      const inside = Math.hypot(x + 0.5 - centreX, y + 0.5 - centreY) <= radius;
      const brightness = Math.max(r, g, b);
      const alpha = inside ? Math.round(255 * Math.min(1, Math.max(0, (brightness - LO) / (HI - LO)))) : 0;
      rgba[dst] = r; rgba[dst + 1] = g; rgba[dst + 2] = b; rgba[dst + 3] = alpha;
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error("no mark found in the source image");

  // Square the crop around the mark's centre so every later resize keeps its
  // proportions without the caller having to think about it.
  const side = Math.max(maxX - minX + 1, maxY - minY + 1);
  const cx = (minX + maxX + 1) / 2;
  const cy = (minY + maxY + 1) / 2;
  const left = Math.max(0, Math.round(cx - side / 2));
  const top = Math.max(0, Math.round(cy - side / 2));
  const cropW = Math.min(side, width - left);
  const cropH = Math.min(side, height - top);

  const cropped = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .extract({ left, top, width: cropW, height: cropH })
    .png()
    .toBuffer();
  return sharp(cropped).rotate(-90).png().toBuffer();
}

/** The vector star (startScreen.mjs) rendered as a `size` square. */
async function vectorStar(size) {
  const svg = STAR.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" `);
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** The star's side at `share` of a `size` square, with the square's parity so both margins are equal. */
function starSide(size, share) {
  const side = Math.round(size * share);
  return side % 2 === size % 2 ? side : side + 1;
}

/** The vector star centred on its field (alpha 0: on nothing), spanning `share` of a `size` square. */
async function iconOnField(size, share, { alpha = 1 } = {}) {
  const side = starSide(size, share);
  const offset = (size - side) / 2;
  return sharp({ create: { width: size, height: size, channels: 4, background: { ...FIELD, alpha } } })
    .composite([{ input: await vectorStar(side), top: offset, left: offset }])
    .png()
    .toBuffer();
}

/** The vector star's shape alone, for themed icons: white at the star's own alpha. */
async function iconSilhouette(size, share) {
  const side = starSide(size, share);
  const { data, info } = await sharp(await vectorStar(side)).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const white = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i += 1) {
    white[i * 4] = 255; white[i * 4 + 1] = 255; white[i * 4 + 2] = 255;
    white[i * 4 + 3] = data[i * info.channels + 3];
  }
  const offset = (size - side) / 2;
  return sharp({ create: { width: size, height: size, channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(white, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png().toBuffer(), top: offset, left: offset }])
    .png()
    .toBuffer();
}

/** An alpha-only silhouette: Android paints notification and themed icons itself. */
async function silhouette(mark, size, scale) {
  const inner = Math.round(size * scale);
  const resized = await sharp(mark).resize(inner, inner, { fit: "contain",
    background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = resized;
  // Keep the shape, discard the colour: white pixels at the mark's own alpha.
  const white = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i += 1) {
    white[i * 4] = 255; white[i * 4 + 1] = 255; white[i * 4 + 2] = 255;
    white[i * 4 + 3] = data[i * info.channels + 3];
  }
  const offset = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(white, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png().toBuffer(), top: offset, left: offset }])
    .png()
    .toBuffer();
}

/** The default profile picture's head and shoulders, quiet against the black. */
const AVATAR_FIGURE = "#3a3a3a";

/**
 * The default profile picture: a black field with a plain head and shoulders,
 * so an account without a picture reads as one rather than as Rora's own mark
 * (owner, 2026-10-01). Drawn here, so it needs no clearance from anyone.
 */
async function defaultAvatar(size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">`
    + `<rect width="512" height="512" fill="#000"/>`
    + `<circle cx="256" cy="204" r="88" fill="${AVATAR_FIGURE}"/>`
    + `<path d="M88 512c0-104 75-178 168-178s168 74 168 178z" fill="${AVATAR_FIGURE}"/>`
    + `</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** The mark on its field at a fixed pixel height, centred on a landscape/portrait canvas. */
async function splash(mark, width, height) {
  const inner = Math.round(Math.min(width, height) * 0.28);
  const resized = await sharp(mark).resize(inner, inner, { fit: "contain",
    background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return sharp({ create: { width, height, channels: 4, background: { ...FIELD, alpha: 1 } } })
    .composite([{ input: resized, top: Math.round((height - inner) / 2), left: Math.round((width - inner) / 2) }])
    .png()
    .toBuffer();
}

const written = [];
const drifted = [];

function emit(absolutePath, buffer) {
  const rel = relative(FRONTEND, absolutePath);
  if (check) {
    if (!existsSync(absolutePath)) { drifted.push(`${rel} (missing)`); return; }
    const current = createHash("sha256").update(readFileSync(absolutePath)).digest("hex");
    const next = createHash("sha256").update(buffer).digest("hex");
    if (current !== next) drifted.push(rel);
    return;
  }
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, buffer);
  written.push(`${rel} (${buffer.length.toLocaleString()} B)`);
}

const LAUNCHER_DENSITIES = [
  { name: "mdpi", launcher: 48, foreground: 108 },
  { name: "hdpi", launcher: 72, foreground: 162 },
  { name: "xhdpi", launcher: 96, foreground: 216 },
  { name: "xxhdpi", launcher: 144, foreground: 324 },
  { name: "xxxhdpi", launcher: 192, foreground: 432 },
];

const STAT_DENSITIES = [
  { name: "mdpi", size: 24 }, { name: "hdpi", size: 36 }, { name: "xhdpi", size: 48 },
  { name: "xxhdpi", size: 72 }, { name: "xxxhdpi", size: 96 },
];

const SPLASHES = [
  ["port", 320, 480], ["port", 480, 800], ["port", 720, 1280], ["port", 960, 1600], ["port", 1280, 1920],
  ["land", 480, 320], ["land", 800, 480], ["land", 1280, 720], ["land", 1600, 960], ["land", 1920, 1280],
];
const SPLASH_DENSITY = ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"];

async function main() {
  const mark = await extractMark();

  // ── Android launcher ─────────────────────────────────────────────────────
  for (const density of LAUNCHER_DENSITIES) {
    const icon = await iconOnField(density.launcher, ICON_STAR_SHARE);
    emit(resolve(RES, `mipmap-${density.name}/ic_launcher.png`), icon);
    emit(resolve(RES, `mipmap-${density.name}/ic_launcher_round.png`), icon);
    // Adaptive foreground: transparent, the star at its share of the visible 72dp.
    emit(resolve(RES, `mipmap-${density.name}/ic_launcher_foreground.png`),
      await iconOnField(density.foreground, ICON_STAR_SHARE * ADAPTIVE_VISIBLE, { alpha: 0 }));
    // Themed (monochrome) icons, Android 13+. Shape only; the system tints it.
    emit(resolve(RES, `mipmap-${density.name}/ic_launcher_monochrome.png`),
      await iconSilhouette(density.foreground, ICON_STAR_SHARE * ADAPTIVE_VISIBLE));
  }

  // ── Android notification ────────────────────────────────────────────────
  // Alpha only: since API 21 Android takes the alpha channel and paints it with
  // the accent colour, so anything else becomes a solid white blob.
  for (const density of STAT_DENSITIES) {
    emit(resolve(RES, `drawable-${density.name}/ic_stat_rora.png`),
      await silhouette(mark, density.size, 0.92));
  }

  // ── Android splash ──────────────────────────────────────────────────────
  emit(resolve(RES, "drawable/splash.png"), await splash(mark, 480, 320));
  for (let i = 0; i < SPLASHES.length; i += 1) {
    const [orientation, width, height] = SPLASHES[i];
    const density = SPLASH_DENSITY[i % 5];
    emit(resolve(RES, `drawable-${orientation}-${density}/splash.png`), await splash(mark, width, height));
  }

  // ── The default profile image ───────────────────────────────────────────
  // Replaces a hotlink to Pinterest's CDN that ran on every render of a profile
  // without a picture — a third-party request per avatar, for an asset that was
  // never rights-cleared for the use. Served from the app's own origin, which
  // in the bundled app means straight out of the package. Not the mark: a
  // profile without a picture shows the black default (defaultAvatar).
  emit(resolve(FRONTEND, "public/brand/default-avatar.png"), await defaultAvatar(512));

  // ── iOS ─────────────────────────────────────────────────────────────────
  // The App Store icon must be opaque and square; iOS applies its own mask.
  emit(resolve(IOS, "AppIcon.appiconset/AppIcon-512@2x.png"),
    await sharp(await iconOnField(1024, ICON_STAR_SHARE)).flatten({ background: FIELD }).png().toBuffer());
  // A conversation notification without a picture of its own (notification
  // contract v2: the avatar route answers 204) shows the app icon's face; the
  // notification service extension carries it.
  emit(resolve(FRONTEND, "ios/App/RoraNotificationService/RoraIcon.png"),
    await sharp(await iconOnField(256, ICON_STAR_SHARE)).flatten({ background: FIELD }).png().toBuffer());
  // The launch screen is the start screen, star and "Rora" together, the
  // same picture as Android's: splashMark.mjs renders it (with Chrome) from
  // startScreen.mjs into Android's splash_mark.png, and iOS carries those
  // exact bytes, laid out by LaunchScreen.storyboard. Not drawn here: after a
  // start screen change, run splashMark.mjs and then this.
  emit(resolve(IOS, "SplashMark.imageset/splash_mark.png"),
    readFileSync(resolve(RES, "drawable-xxxhdpi/splash_mark.png")));

  if (check) {
    if (drifted.length) {
      console.error(`brand assets differ from the source mark (${drifted.length}):`);
      for (const path of drifted) console.error(`  ${path}`);
      process.exit(1);
    }
    console.log("brand assets: every generated file matches its source (public/favi1.png and the start screen's star; iOS's launch mark, splash_mark.png)");
    return;
  }
  console.log(`Generated ${written.length} branding assets from ${relative(FRONTEND, SOURCE)} and the start screen's star:`);
  for (const path of written) console.log(`  ${path}`);
}

await main();
