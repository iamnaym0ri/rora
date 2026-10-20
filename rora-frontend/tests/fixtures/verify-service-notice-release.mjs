import { readdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const directory = resolve(process.argv[2] || 'dist');
const forbidden = ['MAIN-B5-R4-DEV-ONLY', '/__fixture__/service-notice', 'Development notice fixtures', 'Fixture uncertain', 'service-notice-controls'];
const files = [];
function inspect(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) inspect(path);
    else if (/\.(html|js|css|json)$/.test(item.name)) {
      const data = readFileSync(path);
      for (const marker of forbidden) assert.ok(!data.includes(Buffer.from(marker)), `Fixture marker ${marker} in ${path}`);
      files.push({ file: path.slice(directory.length + 1).replaceAll('\\', '/'), sha256: createHash('sha256').update(data).digest('hex') });
    }
  }
}
inspect(directory);
assert.ok(files.some(file => file.file === 'index.html'));
process.stdout.write(JSON.stringify({ directory, fixtureAbsent: true, forbidden, files }, null, 2) + '\n');
