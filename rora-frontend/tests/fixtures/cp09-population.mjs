// Source/fixture inventory, not a claim that 72 phone journeys were repeated.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { resolveVerseActor, can } from '../../src/commands/verseAuthority.js';
import { getVerseCommands } from '../../src/commands/commandRegistry.js';
import { resolveCommandPanelSections } from '../../src/commands/commandPanelContract.js';
const payloads=JSON.parse(readFileSync(new URL('./verse-cp0607-payloads.json',import.meta.url)));
const layouts={reader:['ink_archive','reading_room','broadsheet'],channel_hub:['switchboard','stage_forward_rail','community_map'],showcase_wall:['homeRail','cabinet','promenade']};
const customRoles=[{id:'no_analytics',label:'Helper',capabilities:['verse.members.view']},{id:'resource_manager',label:'Librarian',capabilities:['verse.resources.view','verse.resources.manage']},{id:'partial_moderation',label:'Reviewer',capabilities:['verse.moderation.review']},{id:'revoked',label:'Revoked helper',capabilities:[]}];
const tiers=['owner','mod','member','visitor',...customRoles.map(r=>r.id)],rows=[];
for(const [recipe,names] of Object.entries(layouts))for(const layout of names)for(const tier of tiers){
  const manifest=payloads[recipe].manifest, viewerUserId=30,ownerUserId=tier==='owner'?30:31;
  const isCustom=customRoles.some(role=>role.id===tier);
  const membership=tier==='visitor'?null:{role:isCustom?'member':tier,status:tier==='revoked'?'left':'active',metadata:isCustom?{custom_role:tier}:{}};
  const actor=resolveVerseActor({viewerUserId,ownerUserId,membership,customRoles});
  const commands=getVerseCommands({manifest,verseId:71,viewerUserId,ownerUserId,membership,customRoles});
  const sections=resolveCommandPanelSections({manifest,commands,canActor:key=>can(actor,key),isInsider:actor.hasStanding});
  if(['visitor','revoked'].includes(tier))assert.equal(actor.hasStanding,false);
  if(tier==='no_analytics')assert.equal(can(actor,'verse.analytics.view'),false);
  if(tier==='resource_manager')assert.equal(can(actor,'verse.resources.manage'),true);
  if(tier==='partial_moderation'){assert.equal(can(actor,'verse.moderation.review'),true);assert.equal(can(actor,'verse.moderation.resolve'),false);}
  const legacyActor=resolveVerseActor({viewerUserId,ownerUserId,membership:membership?{...membership,role:tier,metadata:{}}:null,customRoles});
  assert.equal(legacyActor.role,actor.role);
  rows.push({recipe,layout,tier,membership,legacyProjectionRoleEqual:true,role:actor.role,hasStanding:actor.hasStanding,commands:commands.map(c=>c.id),sections:sections.map(s=>s.key),sourceFixture:true,device:'See native coverage table; not inferred from this inventory'});
}
assert.equal(rows.length,72);
writeFileSync(process.argv[2],JSON.stringify({scope:'9 registered layout names × 8 actor populations; shared command selection, not layout-render proof',rows},null,2)+'\n');
process.stdout.write('72 source/fixture population rows; authority assertions pass\n');
