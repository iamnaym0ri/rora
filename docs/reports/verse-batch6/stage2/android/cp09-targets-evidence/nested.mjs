import {step,button,prefix,cap,back,tap} from './flow.mjs';
const scale=process.argv[2]||'100';
cap('reader-'+scale+'-member-detail');
for(const [label,key] of [['Change role','role-assignment'],['Add private note','owner-note'],['Member history','member-history'],['Timeout','timeout']]){
  prefix(label);cap('reader-'+scale+'-'+key);back();
}
back();back();
button('Resources');
prefix('Source Link');cap('reader-'+scale+'-resource-detail');
step('aria','Edit resource');cap('reader-'+scale+'-resource-edit');back();back();
prefix('Add a resource');cap('reader-'+scale+'-resource-create');back();back();
button('Design');prefix('Hero image');cap('reader-'+scale+'-hero');back();
prefix('Background image');cap('reader-'+scale+'-background');back();
prefix('Verse search image');cap('reader-'+scale+'-search-image');back();back();
button('Health');tap("document.querySelector('.v-command-panel summary')");cap('reader-'+scale+'-health-detail');back();
