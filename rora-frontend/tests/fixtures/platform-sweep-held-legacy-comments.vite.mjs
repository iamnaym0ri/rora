import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import base from '../../vite.config.js';
const parts = {
  '/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx': 'CommentsSheet',
  '/src/blocks/features/grunge/postFocusBlock.jsx': 'PostFocusCommentsPanel',
  '/src/blocks/features/grunge/aestheticProfileSharedView.jsx': 'PostCommentsDropdown',
  '/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx': 'PostCommentsDropdown',
};
export default env => {
  if (env.command !== 'serve') throw Error('Comments fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 50133, strictPort: true, proxy: {}, watch: { ignored: ['**/.playwright-cli/**', '**/output/**'] } },
    plugins: [{ name: 'private-comment-components', enforce: 'pre', load(id) {
      const [path, query] = id.split('?');
      if (!query?.startsWith('sweepComments=')) return;
      const entry = Object.entries(parts).find(([suffix]) => path.endsWith(suffix));
      if (!entry) throw Error('Unexpected fixture component');
      const source = query === 'sweepComments=base'
        ? execFileSync('git', ['show', `2c4060f151abf52bbe8d9770e1fdb7e884bd0348:rora-frontend${entry[0]}`], { encoding: 'utf8', maxBuffer: 1024 * 1024 })
        : readFileSync(path, 'utf8');
      return `${source}\nexport { ${entry[1]} as FixtureComments };`;
    } }, ...config.plugins] };
};
