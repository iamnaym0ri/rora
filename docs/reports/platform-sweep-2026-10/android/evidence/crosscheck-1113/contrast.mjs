// Source-token spot checks only. No browser, device, network, or product mutation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const source = 'bdf97cd4a5df8903d37b65a983d3d501b1e4c605';
const here = new URL('./', import.meta.url);
const sources = new Map();
const sha = data => createHash('sha256').update(data).digest('hex');
function file(path) {
  if (!sources.has(path)) {
    const bytes = execFileSync('git', ['show', `${source}:${path}`]);
    assert.equal(readFileSync(path, 'utf8').replace(/\r\n/g, '\n'), bytes.toString('utf8').replace(/\r\n/g, '\n'), `Working source changed: ${path}`);
    sources.set(path, { path, sha256: sha(bytes), text: bytes.toString('utf8') });
  }
  return sources.get(path).text;
}
const theme = 'rora-frontend/src/theme/theme.css';
const main = 'rora-frontend/src/main/main.css';
const reader = 'rora-frontend/src/verse-reader.css';
const broadsheet = 'rora-frontend/src/verse-reader-broadsheet.css';
function ref(path, line, expected) {
  assert.ok(file(path).split('\n')[line - 1]?.includes(expected), `${path}:${line}`);
  return `${path}:${line}`;
}
function token(name) {
  // First declaration is the default dark palette, before the light overrides.
  const match = file(theme).match(new RegExp(`^  ${name}: ([^;]+);`, 'm'));
  assert.ok(match, name);
  return match[1];
}
function fallback(name) {
  const match = file(reader).match(new RegExp(`^  ${name}: var\\(--[^,]+, (.+)\\);`, 'm'));
  assert.ok(match, name);
  return match[1];
}
function rgba(value) {
  if (/^#[\da-f]{6}$/i.test(value)) return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)).concat(1);
  const match = value.match(/^rgba?\(([^)]+)\)$/);
  assert.ok(match, value);
  const channels = match[1].split(',').map(Number);
  if (channels.length === 3) channels.push(1);
  assert.equal(channels.length, 4);
  return channels;
}
function over(fg, bg) {
  assert.equal(bg[3], 1);
  return fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3])).concat(1);
}
function luminance(rgb) {
  return rgb.slice(0, 3).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
}
function ratio(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
assert.equal(ratio(rgba('#ffffff'), rgba('#000000')), 21);
assert.equal(ratio(rgba('#123456'), rgba('#123456')), 1);
assert.deepEqual(over(rgba('rgba(255,255,255,0.5)'), rgba('#000000')), [127.5, 127.5, 127.5, 1]);
const samples = [];
function sample(id, surface, target, foreground, backgroundLayers, criterion, refs, scope) {
  let bg = rgba(backgroundLayers[0]);
  assert.equal(bg[3], 1);
  for (const layer of backgroundLayers.slice(1)) bg = over(rgba(layer), bg);
  const fg = over(rgba(foreground), bg);
  const measured = ratio(fg, bg), required = criterion === '1.4.3' ? 4.5 : 3;
  samples.push({ id, surface, target, foreground, backgroundLayers, compositeForeground: fg.slice(0, 3), compositeBackground: bg.slice(0, 3), ratio: measured, required, passes: measured >= required, criterion: `WCAG 2.2 AA SC ${criterion}`, refs, scope });
}
const base = token('--rora-page-base'), thread = token('--rora-tone-030405-a1');
sample('feed-text', 'Feed', 'Empty-feed paragraph', token('--rora-text-muted'), [base], '1.4.3', [
  ref(main, 4524, 'color: var(--main-muted)'), ref(main, 39, '--main-muted:'),
  ref('rora-frontend/src/main/sections/FeedSection.jsx', 1578, 'No verse packets yet.')
], 'Empty-feed state on flat dark page; no media or error state.');
sample('feed-icon', 'Feed', 'Friends Corner UsersRound glyph', token('--rora-type-a86'), [base, token('--rora-veil-a64'), token('--rora-ink-a045')], '1.4.11', [
  ref(main, 1250, 'background: linear-gradient'), ref(main, 1321, 'background: var(--rora-ink-a045)'), ref(main, 1322, 'color: var(--rora-type-a86)'),
  ref('rora-frontend/src/main/sections/FeedSection.jsx', 1555, '<UsersRound')
], 'Default icon on empty dark feed; both black-veil endpoints produce the same background here. Scrolled media/backdrop and badge excluded.');
sample('dm-text', 'DM thread', 'Message text', token('--rora-type-a92'), [thread], '1.4.3', [
  ref(main, 28277, 'background: var(--rora-tone-030405-a1)'), ref(main, 28579, 'background: transparent'), ref(main, 28580, 'color: var(--rora-type-a92)')
], 'Normal, unselected, non-hover message row.');
sample('dm-time', 'DM thread', 'Message timestamp', token('--rora-type-a42'), [thread], '1.4.3', [
  ref(main, 28509, 'color: var(--rora-type-a42)'), ref(main, 28510, 'font-size: .7rem'),
  ref('rora-frontend/src/main/messages/MessagesSection.jsx', 4961, 'formatMessageTime(message.createdAt)')
], 'Visible informative small text, normal row; no disabled/incidental-text exception. Source-token failure, not a fresh installed measurement.');
for (const [suffix, header] of [['top', '--rora-tone-07070a-a96'], ['bottom', '--rora-tone-050507-a92']]) {
  sample(`dm-back-${suffix}`, 'DM thread', `Back chevron, header ${suffix}`, token('--rora-type-a90'), [thread, token(header), token('--rora-ink-a045')], '1.4.11', [
    ref(main, 28290, 'background: linear-gradient'), ref(main, 28392, 'background: var(--rora-ink-a045)'), ref(main, 28393, 'color: var(--rora-type-a90)'),
    ref('rora-frontend/src/main/messages/MessagesSection.jsx', 4586, '<ChevronLeft')
  ], 'Two gradient-endpoint samples over the flat thread background; no backdrop-content or whole-gradient rendering claim.');
}
sample('settings-title', 'Settings', 'Page title', token('--rora-tonetype-f5f0eb-a1'), [base], '1.4.3', [
  ref(main, 31956, 'background: var(--rora-page-base)'), ref(main, 31984, 'color: var(--rora-tonetype-f5f0eb-a1)'),
  ref('rora-frontend/src/main/settings/SettingsPage.jsx', 871, 'main-settings-page-title')
], 'Conservative normal-text threshold also used for the 24px title.');
sample('settings-label', 'Settings', 'Unselected rail label', token('--rora-type-a90'), [token('--rora-tone-050506-a1')], '1.4.3', [
  ref(main, 32038, 'background: var(--rora-tone-050506-a1)'), ref(main, 32056, 'background: transparent'), ref(main, 32057, 'color: var(--rora-type-a90)'),
  ref('rora-frontend/src/main/settings/components/SettingsRail.jsx', 51, 'main-settings-rail-label')
], 'Default unselected rail item.');
sample('settings-icon', 'Settings', 'Unselected rail section glyph', token('--rora-hue-ffa6c1-a90'), [token('--rora-tone-050506-a1'), 'rgba(255,79,154,.18)'], '1.4.11', [
  ref(main, 32071, 'color: var(--rora-hue-ffa6c1-a90)'), ref(main, 32072, 'background: rgba(255, 79, 154, .18)'),
  ref('rora-frontend/src/main/settings/components/SettingsRail.jsx', 50, '<SectionIcon')
], 'Glyph against the inside of its coloured bed; inset border, chevron, selection and disabled states not assessed.');
sample('verse-title', 'Reader Broadsheet', 'Ribbon name', fallback('--rd-tx'), [fallback('--rd-panel')], '1.4.3', [
  ref(broadsheet, 35, 'background: var(--rdz-mast-bg, var(--rd-panel))'), ref(broadsheet, 46, 'color: var(--rdz-verse-title, var(--rd-tx))'),
  ref('rora-frontend/src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx', 616, 'className="nm"')
], 'Warm fallback palette with rdz bindings unset; not the live custom Verse palette.');
sample('verse-deck', 'Reader Broadsheet', 'Lead excerpt', fallback('--rd-dim'), [fallback('--rd-bg')], '1.4.3', [
  ref(reader, 208, 'background: var(--rd-bg)'), ref(broadsheet, 123, 'color: var(--rd-dim)'),
  ref('rora-frontend/src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx', 209, 'className="deck"')
], 'Warm fallback palette, 17px phone excerpt; no background customisation.');
sample('verse-byline', 'Reader Broadsheet', 'Secondary byline text', fallback('--rd-faint'), [fallback('--rd-bg')], '1.4.3', [
  ref(broadsheet, 131, 'font-size: 13px; color: var(--rd-faint)'),
  ref('rora-frontend/src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx', 210, 'className="rb-byline"')
], 'Warm fallback palette, 13px text.');
sample('verse-focus', 'Reader Broadsheet', 'Focus outline against ribbon panel', '#efdcae', [fallback('--rd-panel')], '1.4.11', [
  ref(reader, 114, '--rd-focus: #efdcae'), ref(reader, 222, 'outline: 2px solid var(--rd-focus)'), ref(broadsheet, 71, 'outline-offset: -2px')
], 'Focus-state colour only on warm fallback panel; no keyboard/touch focus, area or visibility verdict.');
assert.equal(samples.length, 13);
assert.deepEqual(samples.filter(s => !s.passes).map(s => s.id), ['dm-time']);
const result = {
  at: new Date().toISOString(), source, proof: 'C: pinned CSS/source tokens; I: sRGB alpha compositing and WCAG relative-luminance arithmetic. No runtime rendering or physical measurement.',
  criterion: 'WCAG 2.2 AA SC 1.4.3 / SC 1.4.11',
  method: 'Composite each RGBA layer in sRGB over its opaque underlay; linearise channels at 0.04045, luminance weights 0.2126/0.7152/0.0722; (lighter+0.05)/(darker+0.05). Compare full precision, never rounded display. All text conservatively checked at 4.5, non-text at 3.',
  arithmeticControls: { blackWhite: 21, identical: 1, halfWhiteOverBlack: [127.5, 127.5, 127.5] },
  limits: 'Bounded source-palette samples, not full cascade/computed-style, all-theme/all-state or WCAG conformance. No photo/video backgrounds, light mode, owner rdz bindings, selected/hover/disabled states, forced colours, contrast settings, glyph rasterisation or physical TalkBack/focus pass.',
  sources: [...sources.values()].map(({ path, sha256 }) => ({ path, sha256 })), samples,
  count: samples.length, passed: samples.filter(s => s.passes).length, failed: samples.filter(s => !s.passes).length,
  failureFinding: 'PS-UX-ANDROID-422'
};
writeFileSync(new URL('contrast.json', here), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ count: result.count, passed: result.passed, failed: result.failed, samples: samples.map(({ id, ratio, passes }) => ({ id, ratio, passes })) }, null, 2) + '\n');
