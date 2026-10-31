import { validateResourceTypeContent } from '../../../../../backend-logic/verseArch/resources/resourceTypeRegistry.js';
import { resourceOpenTarget } from '../../../../../rora-frontend/src/api/channelResourceShelf.js';
import { writeFileSync } from 'node:fs';
const rows = ['https://example.test/', 'javascript:void(0)', 'data:text/html,synthetic', 'file:///synthetic'].map(url => ({
  url,
  contentValidation: validateResourceTypeContent('link', { url }),
  clientTarget: resourceOpenTarget({ resource_type: 'link', url }),
}));
const result = { at: new Date().toISOString(), kind: 'pure content-validator and client-helper calls; no database or production write', schemaLimit: 'Creation schema source-traced only. Its local import failed because backend zod is not installed; no dependency installation attempted.', rows };
writeFileSync(new URL('resource-url-validation.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
