// Review-only source preparation, no deployment or filesystem side effects.
// The final release assembles this exact three-file delta on the pinned deployed
// base as compatibility source B. B precedes the receipt schema and is retained
// as the rollback target; raw 79b56524 is not compatible after that schema.
import { createHash } from 'node:crypto';

export const lifecycleCompatibilityBase = '79b56524cfd64e52d574a683a9f42fef4a7175e9';
export const lifecycleCompatibilityPins = Object.freeze({
  'backend-logic/roraArch/contracts/accountDeletion.js': '45f1074fa77220a6ed618097beae32b801ea5101b74044ccbe2feb1284225a25',
  'backend-logic/roraArch/services/mobileRetentionService.js': '9297709cb0877328185288b0c7fdde70224c1c2f32fb18751c813a21fff81970',
  'shared/legal/release.json': '890503f8365ec5f1c28c85dc43ef43b3eed8eb4b3038d5c0152ebe3cf6655014',
});
const digest = value => createHash('sha256').update(value).digest('hex');
const replaceOnce = (source, before, after) => {
  if (source.split(before).length !== 2) throw new Error('lifecycle_compatibility_source_drift');
  return source.replace(before, after);
};

export function prepareLifecycleCompatibility(files) {
  for (const [path, hash] of Object.entries(lifecycleCompatibilityPins)) {
    if (typeof files[path] !== 'string' || digest(files[path]) !== hash) {
      throw new Error(`lifecycle_compatibility_source_drift: ${path}`);
    }
  }
  const [manifestPath, retentionPath, legalPath] = Object.keys(lifecycleCompatibilityPins);
  const manifest = replaceOnce(files[manifestPath],
    '  { table: "client_operation_receipts",',
    `  // Explicit reviewed classification. CASCADE is safe before table creation:
  // the real purge skips absent cascade tables; once installed, its user_id FK
  // removes full receipts and tombstones with this account only. Never drop it.
  { table: "verse_dm_operation_receipts", columns: ["user_id"], disposition: DISPOSITION.CASCADE },
  { table: "client_operation_receipts",`);
  const nextFunction = '\n}\n\nexport async function cleanupPushRetention';
  const retention = replaceOnce(files[retentionPath], '  return { completed };' + nextFunction,
    `  const native = await db.rpc('expire_verse_dm_operations_v1', { p_limit: boundedLimit(limit) });
  if (native.error) throw native.error;
  return { completed, nativeExpired: Number(native.data) || 0 };` + nextFunction);
  const legal = JSON.parse(files[legalPath]);
  if (legal.activationAllowed !== false) throw new Error('lifecycle_compatibility_legal_activation');
  legal.sourceBindings[manifestPath] = digest(manifest);
  legal.sourceBindings[retentionPath] = digest(retention);
  return { [manifestPath]: manifest, [retentionPath]: retention, [legalPath]: JSON.stringify(legal, null, 2) + '\n' };
}
