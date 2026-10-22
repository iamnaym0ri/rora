// Documentation-only extraction of exact V1 preset coordinates and projected tokens.
import {writeFileSync} from 'node:fs';
import {SHOWCASE_PRESETS,SHOWCASE_CANONICAL_BASE} from '../../../../../rora-frontend/src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
import {projectShowcaseTokens} from '../../../../../rora-frontend/src/designStudio/core/recipes/showcase/showcaseTokenProjection.mjs';
const names=['nocturneGallery','whiteCube','paperArchive','mossAtelier'];
const rows=names.map(name=>{const p=SHOWCASE_PRESETS.find(p=>p.presetKey===`showcase.preset.${name}.v1`);const presentation={};for(const e of p.entries)(presentation[e.surfaceKey]??={})[e.propertyKey]=e.value;return {name,presetKey:p.presetKey,version:p.version,entries:p.entries,tokens:projectShowcaseTokens(presentation,SHOWCASE_CANONICAL_BASE)}});
writeFileSync(new URL('showcase-configurations.json',import.meta.url),JSON.stringify({source:'dec33f2181d378b97cae4d62e7281a672d27692d; these directories equal android736c1375',method:'actual production V1 preset and token projection; no round-trip or physical claim',rows},null,2)+'\n');
