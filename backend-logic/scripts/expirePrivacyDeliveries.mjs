// Run on the restricted operator host holding prepared response artifacts.
// No network, mail, raw evidence deletion, or recursive traversal.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expirePrivacyDeliveryCopy, privateCaseDirectory } from '../shared/privacyResponse.js';
import { logger } from '../shared/logger.js';
export async function expirePreparedDeliveries(directory) {
  const root = await privateCaseDirectory(directory);
  const counts = { examined: 0, expired: 0, skipped: 0, failed: 0 };
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) { counts.skipped++; continue; }
    const child = path.join(root, entry.name);
    try {
      const metadata = await fs.lstat(path.join(child, 'delivery.json'));
      if (!metadata.isFile() || metadata.isSymbolicLink() || (metadata.mode & 0o077)) throw new Error('unsafe_delivery_metadata');
      counts.examined++;
      if ((await expirePrivacyDeliveryCopy(child)).expired) counts.expired++;
    } catch (error) {
      if (error.code === 'ENOENT') counts.skipped++;
      else counts.failed++;
    }
  }
  return counts;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2];
  if (!directory || !path.isAbsolute(directory)) throw new Error('absolute_private_cases_root_required');
  expirePreparedDeliveries(directory).then(counts => {
    logger.info({ counts, context: 'privacy.delivery.expiry' }, 'Prepared response expiry checked');
    if (counts.failed) process.exitCode = 1;
  }).catch(() => {
    logger.error({ context: 'privacy.delivery.expiry' }, 'Prepared response expiry failed');
    process.exitCode = 1;
  });
}
