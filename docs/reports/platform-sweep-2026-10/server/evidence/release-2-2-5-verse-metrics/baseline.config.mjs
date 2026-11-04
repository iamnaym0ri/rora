// Negative control: Vite loads exact fetched base bytes without overwriting the worktree.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import config from '../release-2-2-5-media/vitest.config.mjs';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const base = 'b461a6c5917fbda6b42e07cc89a05d629d11a248';
const paths = ['backend-logic/verseArch/verseModel.js', 'backend-logic/verseArch/verseService.js',
  'backend-logic/verseArch/controlPlane/controlOverviewService.js'];
const originals = new Map(paths.map(path => [root + path, execFileSync('git', ['show', `${base}:${path}`], { cwd: root, encoding: 'utf8' })]));
export default { ...config, plugins: [...(config.plugins || []), { name: 'exact-base-counts', enforce: 'pre',
  load(id) { return originals.get(id.split('?')[0]) ?? null; } }] };
