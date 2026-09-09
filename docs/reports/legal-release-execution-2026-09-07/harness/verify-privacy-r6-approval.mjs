import fs from 'node:fs';
const catalog = JSON.parse(fs.readFileSync('shared/legal/catalog.json', 'utf8'));
const r5 = catalog.documents['privacy:2026-09-08.r5:846bdf702679b580'];
const r6 = catalog.documents['privacy:2026-09-09.r6:6c07fc4c65bec7d8'];

// The three paragraphs reproduced in docs/parking2.md section 11, verbatim.
const APPROVED = {
  p8: 'We use a content delivery network (CDN) to keep temporary copies of publicly accessible media closer to viewers. This can include public user uploads, helping pages load faster and reducing repeated transfers from storage. Media that requires a particular account, membership or other restricted audience uses access checks and is not offered for shared CDN caching.',
  p9: 'The public-media CDN copies described in section 8 are separate from cookies and storage on your device. Clearing browser data does not remove a copy held by the CDN; changing access or removing content starts the controlled-copy process described in section 10.',
  p10: 'An audience change updates Rora’s access checks and starts removal of affected CDN copies. A removal request can be saved before controlled-copy cleanup finishes. Failed cache or storage removal stays queued for retry and is not confirmation of completion. Before deleting a stored file, we check for other current uses; remaining access must still follow those uses’ permissions. The recovery period and restricted retention exceptions below continue to apply, separately from copies independently kept by recipients.',
};

const byId = (doc) => Object.fromEntries(doc.content.sections.map((s) => [s.id, s]));
const a = byId(r5), b = byId(r6);
console.log('r5 sections:', Object.keys(a).length, '| r6 sections:', Object.keys(b).length);
console.log('same section ids/titles:', JSON.stringify(Object.keys(a)) === JSON.stringify(Object.keys(b))
  && Object.keys(a).every((id) => a[id].title === b[id].title));

let addedTotal = 0, removedTotal = 0;
const added = {};
for (const id of Object.keys(b)) {
  const before = a[id]?.paragraphs || [], after = b[id].paragraphs || [];
  const gained = after.filter((p) => !before.includes(p));
  const lost = before.filter((p) => !after.includes(p));
  addedTotal += gained.length; removedTotal += lost.length;
  if (gained.length || lost.length) {
    added[id] = gained;
    console.log(`\nsection ${id} (${b[id].title}): +${gained.length} -${lost.length}`);
    for (const p of lost) console.log('  REMOVED:', p.slice(0, 120));
  }
}
console.log(`\ntotal added: ${addedTotal}, total removed: ${removedTotal}`);
console.log('\n--- do the added paragraphs match the approved text exactly? ---');
for (const [key, text] of Object.entries(APPROVED)) {
  const hit = Object.entries(added).find(([, list]) => list.includes(text));
  console.log(`${key}: ${hit ? `EXACT MATCH in section "${hit[0]}"` : 'NOT FOUND'}`);
}
const flatAdded = Object.values(added).flat();
console.log('\nadded paragraphs not covered by the approval:',
  flatAdded.filter((p) => !Object.values(APPROVED).includes(p)).length);
for (const p of flatAdded.filter((p) => !Object.values(APPROVED).includes(p))) console.log('  EXTRA:', p.slice(0, 200));

// Terms must be untouched between the approved r5 and what ships as upcoming.
const terms = catalog.documents['terms:2026-09-08.r5:d8976c930f732319'];
const approval = JSON.parse(fs.readFileSync('docs/reports/legal-release-execution-2026-09-07/owner-approval-2026-09-08.json', 'utf8'));
console.log('\nterms id matches the recorded approval:', approval.documents?.terms === terms.id);
console.log('terms hash matches the recorded approval:', approval.documentHashes?.terms === terms.sha256);
console.log('privacy id recorded as approved on 09-08:', approval.documents?.privacy);
