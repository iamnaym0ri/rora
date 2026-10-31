import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root = new URL('../../../../../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const apk = readFileSync('C:/rw/verse-s2-out/s2-s2-ux2r.apk');
const entries = readZip(apk);
const sdkVersions = entries.filter(e => /^(?:firebase-|play-services-|transport-|tasks|protolite).*\.properties$/.test(e.name)).map(e => {
  const raw = entryBytes(apk,e).toString('utf8');
  return { file: e.name, version: raw.match(/^version=(.*)$/m)?.[1]?.trim() || null };
});
const dex = entries.filter(e => /\.dex$/.test(e.name)).map(e => entryBytes(apk,e).toString('latin1')).join('\n');
const checks = ['com/google/firebase/messaging/FirebaseMessaging;', 'com/google/firebase/installations/FirebaseInstallations;', 'com/google/firebase/analytics/FirebaseAnalytics;', 'com/google/firebase/crashlytics/FirebaseCrashlytics;', 'com/google/android/gms/ads/identifier/AdvertisingIdClient;', 'com/google/android/play/agesignals/AgeSignalsManager;'];
const cpLines = read('docs/reports/verse-batch6/stage2/android/cp09-final-a16-table.md').split(/\r?\n/);
const cpRows = cpLines.filter(x=>/^\| \d+ \|/.test(x)).map(x=>x.split('|').slice(1,-1).map(s=>s.trim()));
const partial = cpRows.filter(row => row[2] === 'P½');
if (cpRows.length !== 142 || partial.length !== 18) throw new Error('CP table shape changed; inspect before claiming counts');
const result = {
  at: new Date().toISOString(), source: execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  proof: 'retained APK now SHA256-equal to installed A16; source package lock; historical CP table, not fresh setting proofs',
  js: Object.fromEntries(Object.entries(JSON.parse(read('rora-frontend/package-lock.json')).packages).filter(([k])=>/^node_modules\/(?:@capacitor\/[^/]+|livekit-client|axios|react|react-dom|react-router)$/.test(k)).map(([k,v])=>[k.replace('node_modules/',''),v.version])),
  sdkVersions, dexClassPresence: Object.fromEntries(checks.map(k=>[k,dex.includes(k)])),
  cp: { total: cpRows.length, full: cpRows.filter(r=>r[2]==='P').length, partial: partial.map(r=>({row:Number(r[0]),setting:r[1],android:r[2],iphone:r[3],coverage:r[4],prerequisite:r[5],limit:r[6]})) }
};
writeFileSync(new URL('inventory.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
