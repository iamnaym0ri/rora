// 2.2.19j live check (API container, after the deploy): Verse creation's deployed picture check on three WebP stills.
// Probe + judge only (no network, nothing stored). Prints the facts and the sentence a person would see.
import fs from 'node:fs';
const ci = await import('/app/backend-logic/verseArch/translation/creationImages.js');
for (const f of ['lossless-poster-8192x6144.webp', 'lossy-photo-8192x6144-q75.webp', 'lossless-screen-8192x6144.webp']) {
  const b = fs.readFileSync('/tmp/rora-2219j-live/files/' + f); const t0 = Date.now();
  const facts = await ci.probeImageFacts(b); const j = ci.judgeImageFacts(facts, { expectedFormat: 'webp' });
  console.log(JSON.stringify({ check: 'creation', file: f, ms: Date.now() - t0, webpLossless: facts.webpLossless, bytes: facts.bytes,
    judged: j?.reason ?? null, sentence: j ? ci.imageProblemSentence({ label: 'The Verse banner', ...j }) : null }));
}
