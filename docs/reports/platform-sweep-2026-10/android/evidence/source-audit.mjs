import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const files = git('ls-files', 'rora-frontend/src').split('\n').filter(f => /\.[cm]?[jt]sx?$/.test(f) && !/(?:__tests__|__harness__|\.(?:test|spec|contract)\.)/.test(f));
const rules = [
  ['raw-html-or-code-sink', /dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML\(|\beval\(|new Function\(|document\.write\(|createContextualFragment\(|srcDoc\s*=/],
  ['cross-window-message', /\bpostMessage\(|addEventListener\(["']message["']/],
  ['service-worker-registration', /serviceWorker\.register\(/],
  ['dynamic-script-element', /createElement\(["']script["']/],
];
const matches = [];
for (const file of files) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const [rule, pattern] of rules) if (pattern.test(line)) matches.push({ file, line: i + 1, rule });
  });
}
const report = {
  at: new Date().toISOString(), base: git('rev-parse', 'HEAD'), product: git('rev-parse', 'ccee4b3f'),
  frontendTree: git('rev-parse', 'HEAD:rora-frontend'),
  productFrontendTree: git('rev-parse', 'ccee4b3f:rora-frontend'),
  trackedProductionFilesSearched: files.length, matches,
  deployGuards: ['rora-frontend', 'rora-landing', 'rora-waitlist'].map(root => ({ file: root + '/vercel.json', deploymentEnabled: JSON.parse(readFileSync(root + '/vercel.json')).git.deploymentEnabled })),
  limits: 'Pattern inventory plus manually traced auth/storage/native/resource paths. Not whole-program taint analysis; zero pattern matches is not a complete XSS proof. node_modules runtime review limited to Capacitor 8.5.2 bridge/config.',
};
writeFileSync(new URL('source-audit.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
