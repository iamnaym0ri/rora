// Read-only compiler/provider inventory. This is source evidence, not write proof.
// Run from the repository root; no database, production config or freeze writes.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const req = createRequire(path.join(root, 'backend-logic/package.json'));
const tc = req('./verseArch/templateCompiler/index.cjs');
const records = [];
for (const [archetype, recipe, provider] of [
  ['editorial_journal', 'reader', 'readerCommands'],
  ['chat_community', 'channel_hub', 'channelHubCommands'],
  ['gallery_showcase', 'showcase_wall', 'showcaseCommands'],
]) {
  const selection = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
  const compiled = tc.compileVersePayload('aesthetic_club', { tone: 'expressive', privacy: 'public',
    hero: { type: 'palette', value: '#7c5cff' }, name: 'Isolated source inventory', slug: 'source-inventory',
    archetype, recipe, variant: selection.variant, mode: selection.mode, recipeStarter: selection.starter }, { verseId: 71 });
  if (!compiled.valid) throw new Error(`Invalid compiled ${recipe}`);
  const panel = compiled.payload.manifest.runtime.commandPanel;
  const caps = panel.capabilities;
  const module = await import(pathToFileURL(path.join(root, `rora-frontend/src/commands/providers/${provider}.js`)));
  const commands = module.buildCommands({ capabilities: caps, role: 'owner', verseId: 71, verseRooms: [] });
  const declarations = (caps.operationalControls || []).flatMap(group => group.commandIds || []);
  const relevant = commands.filter(row => /invite|report|moderation:queue/.test(row.id)).map(row => ({
    id: row.id, intent: row.intent, payload: row.payload, requiredCapability: row.requiredCapability || null,
  }));
  records.push({ recipe, variant: selection.variant, valid: compiled.valid, moderation: caps.moderation,
    communication: caps.communication, declaredGovernance: declarations.filter(id => /invite|report/.test(id)), commands: relevant,
    gaps: recipe === 'channel_hub' ? [] : [
      ...(!commands.some(row => row.payload?.moderationPage === 'reports') ? ['No staff Reports task command'] : []),
      ...(!commands.some(row => row.id === 'comms:invite') ? ['No create-invite command/declaration'] : []),
      ...(!commands.some(row => row.id === 'access:invite-links') ? ['No invite-list command/declaration'] : []),
      ...(caps.moderation === false ? ['Moderation disabled in compiler declaration'] : []),
      ...(!commands.some(row => row.intent === 'OPEN_REPORT_TARGET_SHEET') ? ['No member Report entry'] : []),
    ],
  });
}
const result = { kind: 'source inventory; gaps remain open', base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  serverSource: '55927c6af32018e247810784ec0489f082b8b906', records };
writeFileSync(new URL('declarations.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
