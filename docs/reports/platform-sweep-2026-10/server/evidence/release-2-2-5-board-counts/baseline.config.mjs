// Negative control: Vite loads exact fetched base bytes without overwriting the worktree.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import config from '../release-2-2-5-media/vitest.config.mjs';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const base = 'f5685dfc8474eebe04de10aa78534e6f5ff75466';
const paths = ['backend-logic/verseArch/verseModel.js', 'backend-logic/verseArch/verseService.js',
  'backend-logic/roraArch/services/subaccountContentService.js', 'backend-logic/roraArch/services/verseEngagementService.js'];
const originals = new Map(paths.map(path => [root + path, execFileSync('git', ['show', `${base}:${path}`], { cwd: root, encoding: 'utf8' })]));
export default { ...config, plugins: [...(config.plugins || []), { name: 'exact-base-counts', enforce: 'pre',
  load(id) { return originals.get(id.split('?')[0]) ?? null; } }] };
