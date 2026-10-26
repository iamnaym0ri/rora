import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const tc = require('../../../../../../backend-logic/verseArch/templateCompiler/index.cjs');
const manifests = {};
for (const [archetype, recipe] of [['editorial_journal','reader'],['chat_community','channel_hub'],['gallery_showcase','showcase_wall']]) {
  const selection = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
  const result = tc.compileVersePayload('aesthetic_club', { tone:'expressive', privacy:'public', hero:{type:'palette',value:'#7c5cff'}, name:'Fixture community', slug:'fixture-community', archetype, recipe, variant:selection.variant, mode:selection.mode, recipeStarter:selection.starter }, {verseId:71});
  if (!result.valid) throw new Error('Fixture compiler refused');
  manifests[recipe] = result.payload.manifest;
}
writeFileSync('rora-frontend/tests/fixtures/verse-cp04-manifests.json', JSON.stringify(manifests,null,2)+'\n');
