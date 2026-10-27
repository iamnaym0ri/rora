import '../../src/mobile/mobileExperience.css';
if (location.hostname !== 'b6-reader-fixture.local') throw Error('CP09 requires isolated origin');
const q = new URLSearchParams(location.search);
const style = document.createElement('style');
style.textContent = '.cp-review-controls{display:none!important}.cp09-launcher{position:fixed;right:0;top:105px;width:44px;z-index:2147483647;color:#111;background:#fff}.cp09-launcher[open]{left:8px;right:8px;width:auto;max-height:70vh;overflow:auto}.cp09-launcher summary{min-height:44px;padding:8px}.cp09-launcher a{display:block;padding:12px;color:#134e8a;font:16px sans-serif}.cp-prototype{height:calc(var(--mobile-visible-height,100dvh) - 40px)!important;margin-top:40px!important}';
style.textContent += '.cp09-launcher a[hidden]{display:none!important}';
document.head.append(style);
const menu = document.createElement('details'); menu.className='cp09-launcher'; menu.innerHTML='<summary aria-label="Fixture tasks">…</summary>';
const links = {
  'Reader Reading Room':'verse=reading-room-0','Reader Broadsheet':'verse=broadsheet-0',
  'Hub Switchboard':'verse=foundry-switchboard','Hub Stage':'verse=foundry-stage-forward-rail',
  'Showcase Home Rail':'verse=gallery-homerail-whitecube-owner-v2','Showcase Cabinet':'verse=gallery-cabinet-whitecube-owner-v2',
  'Curator mixed refusal':'verse=reading-room-0&variant=curator-refused', 'Reader refused note':'verse=reading-room-0&variant=note-refused',
  'Hub form 200':'verse=foundry-switchboard&scale=200',
  'Hub channel refusal':'verse=foundry-stage-forward-rail&variant=channel-refused',
  'Hub access journey':'verse=foundry-switchboard&variant=journey-proof',
  'Members':'family=cp04','Roles refused':'family=cp04&variant=role-refused','Members mod':'family=cp04&tier=mod&recipe=channel_hub',
  'Reports Reader':'family=cp04&page=reports&recipe=reader','Reports Hub':'family=cp04&page=reports&recipe=channel_hub','Invites':'family=cp04&page=invites',
  'Resources':'family=cp05','Resources member':'family=cp05&tier=member','Narrowing refused':'family=cp05&variant=narrow','Appearance':'family=cp05&page=appearance',
  'Appearance held':'family=cp05&page=appearance&variant=pending','Appearance refused':'family=cp05&page=appearance&variant=refused',
  'Lifecycle':'family=cp05&page=lifecycle','Leave':'family=cp05&page=member&tier=member', 'Add-ons':'family=cp05&page=services',
  'Overview':'family=cp0607&page=overview','Insights':'family=cp0607&page=insights','Health':'family=cp0607&page=diagnostics','Activity':'family=cp0607&page=logs','Setup':'family=cp0607&page=setup','About member':'family=cp0607&page=about&tier=member',
  'Access unavailable':'family=cp04&page=access&recipe=channel_hub', 'Comments uncertain':'family=cp0607&variant=not-applied&recipe=channel_hub',
  'Resource admission':'family=cp05&variant=admission-states', 'Report conflict':'family=cp04&page=reports&variant=unknown&recipe=reader',
  'Reader member':'verse=reading-room-0&tier=member', 'Hub member':'verse=foundry-switchboard&tier=member', 'Showcase member':'verse=gallery-homerail-whitecube-owner-v2&tier=member',
  'Reader Ink':'verse=reading-room-0&layout=reader.layout.ink_archive.v1',
  'Hub Map':'verse=foundry-switchboard&layout=channel_hub.layout.community_map.v1',
  'Showcase Promenade':'verse=gallery-homerail-whitecube-owner-v2&layout=showcase.layout.promenade.v1',
  'Roles duplicate':'family=cp04&variant=role-duplicate', 'Role removed':'family=cp04&variant=assignment-unknown',
  'Images failed':'family=cp05&page=appearance&variant=image-read-failed','Images missing':'family=cp05&page=appearance&variant=image-not-found',
  'Images network':'family=cp05&page=appearance&variant=image-network','Images unknown':'family=cp05&page=appearance&variant=image-unknown',
  'Images awaiting review':'family=cp05&page=appearance&variant=image-awaiting-review','Images empty':'family=cp05&page=appearance&variant=image-empty',
  'Resource packs':'family=cp05',
  'Candidate resources':'family=cp05&scale=130',
  'Sweep history':'family=cp04&variant=history-pages',
  'Sweep reports older':'family=cp04&page=reports&variant=report-pages&recipe=channel_hub',
  'Sweep unknown member':'family=cp04&variant=unknown',
  'Sweep unknown roles':'family=cp04&variant=unknown',
  'Sweep role conflict':'family=cp04&variant=revision-conflict',
  'Sweep role in use':'family=cp04&variant=role-in-use',
  'Sweep stored upload':'family=cp05&variant=stored-no-file',
  'Sweep old upload':'family=cp05&variant=old-unkeyed',
  'Sweep lost create':'family=cp05&variant=unknown-create',
  'Sweep missing create':'family=cp05&variant=missing-create',
  'Sweep lost archive':'family=cp05&variant=unknown-archive',
  'Sweep lost remove':'family=cp05&variant=unknown-delete',
  'Sweep lost restore':'family=cp05&variant=unknown-restore',
  'Sweep lost visual':'family=cp05&page=appearance&variant=unknown-visual',
  'Sweep lost Verse restore':'family=cp05&page=lifecycle&variant=unknown-verse-restore',
  'Sweep lost leave':'family=cp05&page=member&tier=member&variant=unknown-leave',
  'Sweep partial':'family=cp05&variant=partial-read',
  'Sweep placement unknown':'family=cp05&variant=placement-unknown',
  'Sweep hidden settlement':'family=cp05&variant=missing-access',
  'Sweep held':'family=cp05&variant=admission-failed',
  'Sweep admission unknown':'family=cp05&variant=admission-state',
  'Sweep assets':'family=cp05&variant=sweep-assets',
  'Human review':'family=cp05&variant=human-review',
  'Hub insights':'family=cp0607&recipe=channel_hub&page=insights',
  'Hub controls':'family=cp0607&recipe=channel_hub&page=recipe',
  'Sweep access request':'verse=foundry-switchboard&variant=journey-proof&tier=member',
};
for(const [recipe,verse] of Object.entries({Reader:'reading-room-0',Hub:'foundry-switchboard',Showcase:'gallery-homerail-whitecube-owner-v2'}))
  for(const tier of ['mod','visitor','no_analytics','resource_manager','partial_moderation','revoked'])links[recipe+' '+tier]='verse='+verse+'&tier='+tier;
for(const [label,params] of Object.entries(links)){const a=document.createElement('a');a.textContent=label;a.href='/?reset=1&'+params;menu.append(a);}
const filter=document.createElement('input');filter.setAttribute('aria-label','Find fixture task');filter.placeholder='Find fixture task';filter.style.cssText='display:block;width:95%;min-height:44px;font:16px sans-serif';
filter.addEventListener('input',()=>{for(const link of menu.querySelectorAll('a'))link.hidden=!link.textContent.toLowerCase().includes(filter.value.toLowerCase());});
menu.insertBefore(filter,menu.querySelector('a'));document.body.append(menu);
document.documentElement.style.webkitTextSizeAdjust = `${Number(q.get('scale')||100)}%`;
if(q.get('family')==='cp04') void import('./verse-cp04-family.jsx');
else if(q.get('family')==='cp05') void import('./verse-cp05-family.jsx');
else if(q.get('family')==='cp0607') void import('./verse-cp0607-family.jsx');
else void import('./verse-b6-device.js');
