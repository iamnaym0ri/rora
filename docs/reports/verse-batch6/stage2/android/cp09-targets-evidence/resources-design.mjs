import {step,button,prefix,cap,back,tap} from './flow.mjs';
const scale=process.argv[2]||'100';
back();prefix('Background image');cap('reader-'+scale+'-background');back();prefix('Verse search image');cap('reader-'+scale+'-search-image');back();back();
button('Resources');
for(const name of ['Link','Text','File']){button(name);cap('reader-'+scale+'-create-'+name.toLowerCase());back();}
prefix('Import starter pack');cap('reader-'+scale+'-packs');back();
prefix('Source Link');prefix('Archive');cap('reader-'+scale+'-archive-confirm');button('Cancel');
prefix('Remove from library');cap('reader-'+scale+'-remove-confirm');button('Cancel');
step('aria','Report resource');cap('reader-'+scale+'-resource-report');back();back();back();
