import { ESLint } from '../../../../../../rora-frontend/node_modules/eslint/lib/api.js';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
const files = new Set(execFileSync('git', ['ls-files', 'rora-frontend'], { encoding: 'utf8' }).trim().split(/\r?\n/).filter(p => /\.(js|jsx|mjs|ts|tsx)$/.test(p)));
for (const file of ['src/verses/aestheticPhone/curatedPosts.js', 'src/verses/aestheticPhone/CuratedPostCredit.jsx',
  'tests/contracts/pexelsAsPosts228.test.mjs', 'tests/fixtures/pexels228.jsx', 'tests/fixtures/pexels228.vite.mjs', 'tests/fixtures/runPexels228.mjs']) files.add(`rora-frontend/${file}`);
const lint = new ESLint({ cwd: path.resolve('rora-frontend') });
const results = await lint.lintFiles([...files].map(p => path.resolve(p)));
writeFileSync('output/pexels228/lint-tracked.json', JSON.stringify(results, null, 2) + '\n');
const summary = { files: results.length, errors: results.reduce((n, r) => n + r.errorCount, 0), warnings: results.reduce((n, r) => n + r.warningCount, 0),
  failed: results.filter(r => r.errorCount).map(r => ({ file: r.filePath, messages: r.messages.map(m => ({ line: m.line, rule: m.ruleId, message: m.message })) })) };
writeFileSync('docs/reports/platform-sweep-2026-10/android/evidence/round228/lint-summary.json', JSON.stringify(summary, null, 2) + '\n');
process.stdout.write(JSON.stringify(summary) + '\n');
if (summary.errors) process.exitCode = 1;
