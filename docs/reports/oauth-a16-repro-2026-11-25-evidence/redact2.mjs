// node redact.mjs <outDir> : copy the chosen raw A16 screenshots into the evidence folder; blur the Google account rows
// (names, emails, pictures) on the chooser, crop the end-of-run feed to its header. Raw files never leave tmp-scripts.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire('C:/rw/main-b4/backend-logic/package.json');
const sharp = require('sharp');
const RAW = 'C:/rw/tmp-scripts/oa/raw/';
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const plan = [
  ['210625-r-google1.png', '11-rerun-app-google-chooser-redacted.png', { blur: [40, 990, 1000, 560] }],
  ['210644-r-google3.png', '12-rerun-app-landed-joined-feed-header.png', { crop: [0, 0, 1080, 260] }],
  ['210727-r-discord.png', '13-rerun-abandoned-app-discord-attempt.png'],
  ['210757-r-web1.png', '14-rerun-web-login-signed-out.png'],
  ['210846-r-web3.png', '15-rerun-web-google-signed-in-header.png', { crop: [0, 0, 1080, 420] }],
  ['210923-r-end.png', '16-rerun-end-joined-feed-header.png', { crop: [0, 0, 1080, 260] }],
];
const _old = [
  ['200828-login.png', '01-app-add-account-login.png'],
  ['200840-google1.png', '02-app-google-chooser-redacted.png', { blur: [40, 990, 1000, 560] }],
  ['200916-google4.png', '03-app-google-failed.png'],
  ['201148-discord2.png', '04-app-discord-login-page.png'],
  ['201226-apple1.png', '05-app-apple-signin-page.png'],
  ['201330-web1.png', '06-web-login.png'],
  ['201347-web2.png', '07-web-google-chooser-redacted.png', { blur: [40, 990, 1000, 560] }],
  ['201405-web3.png', '08-hijack-app-came-to-front.png'],
  ['201536-web7.png', '09-web-google-signed-in.png'],
  ['201635-end-feed.png', '10-end-joined-feed-header.png', { crop: [0, 0, 1080, 260] }],
];
for (const [src, dst, opt = {}] of plan) {
  let img = sharp(RAW + src);
  if (opt.blur) {
    const [left, top, width, height] = opt.blur;
    const patch = await sharp(RAW + src).extract({ left, top, width, height }).blur(40).modulate({ brightness: 0.6 }).toBuffer();
    img = sharp(await sharp(RAW + src).composite([{ input: patch, left, top }]).png().toBuffer());
  }
  if (opt.crop) { const [left, top, width, height] = opt.crop; img = img.extract({ left, top, width, height }); }
  await img.png().toFile(out + '/' + dst);
  console.log(dst);
}
