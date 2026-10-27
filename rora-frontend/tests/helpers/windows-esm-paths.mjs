// Test invocation adapter only. Node's ESM loader needs file URLs for Windows
// absolute imports used by the unchanged server-owned source contracts.
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
registerHooks({resolve(specifier,context,nextResolve){
  return nextResolve(/^[A-Za-z]:[\\/]/.test(specifier)?pathToFileURL(specifier).href:specifier,context);
}});
