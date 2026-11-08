// Negative controls load only the changed module from the exact parent; the
// working tree and other checkouts are never replaced or reset.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const base = '2a695302833fe0e0d4226f1b617762ec8be13f6c';
const root = path.resolve('..');
const dataUrl = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const resolveImports = (source, file, override = new Map()) => source.replace(/from\s+(['"])(\.[^'"]+)\1/g,
  (_match, quote, specifier) => {
    const resolved = path.resolve(path.dirname(file), specifier);
    return `from ${quote}${override.get(resolved) || pathToFileURL(resolved).href}${quote}`;
  });
const rows = [];
for (const [module, test, expectedFailures] of [
  ['src/platform/composerStages.js', 'src/platform/imagePostSubmission.test.mjs', 2],
  ['src/blocks/features/showcase/showcasePosting.js', 'src/blocks/features/showcase/showcasePosting.test.mjs', 1],
]) {
  const modulePath = path.resolve(module), testPath = path.resolve(test);
  const old = execFileSync('git', ['show', `${base}:rora-frontend/${module}`], { cwd: root, encoding: 'utf8' });
  const replacement = dataUrl(resolveImports(old, modulePath));
  const testSource = resolveImports(readFileSync(testPath, 'utf8'), testPath, new Map([[modulePath, replacement]]));
  const run = spawnSync(process.execPath, ['--test-name-pattern=reloaded content refusal|Edit draft after|definite refusal first', '--input-type=module'], {
    input: `await import(${JSON.stringify(dataUrl(testSource))});`, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
  });
  const output = (run.stdout || '') + (run.stderr || '');
  const failed = Number(output.match(/(?:#|ℹ) fail (\d+)/)?.[1]);
  // Save concise assertions rather than data: module URLs containing the full
  // historical source in stack traces.
  const names = [...new Set([...output.matchAll(/(?:not ok \d+ - |✖ )([^\n]+)/g)]
    .map(match => match[1]).filter(name => name !== 'failing tests:'))];
  rows.push({ base, module, exitCode: run.status, failed, expectedFailures, expectedRed: run.status !== 0 && failed === expectedFailures, names });
}
writeFileSync(process.argv[2], JSON.stringify(rows, null, 2) + '\n');
process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
process.exitCode = rows.every(row => row.expectedRed) ? 0 : 1;
