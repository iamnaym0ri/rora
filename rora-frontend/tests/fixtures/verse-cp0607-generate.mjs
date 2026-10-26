import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const tc = require('../../../backend-logic/verseArch/templateCompiler/index.cjs');
const output = {};
for (const [archetype, recipe] of [['editorial_journal', 'reader'], ['chat_community', 'channel_hub'], ['gallery_showcase', 'showcase_wall']]) {
  const r = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
  output[recipe] = tc.compileVersePayload('aesthetic_club', { tone: 'expressive', privacy: 'public', hero: { type: 'palette', value: '#7c5cff' },
    name: 'Fixture community', slug: 'fixture-community', tagline: 'A place for careful conversations.',
    archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter }, { verseId: 71 }).payload;
}
writeFileSync(new URL('./verse-cp0607-payloads.json', import.meta.url), JSON.stringify(output, null, 2) + '\n');
