// Existing node contract suites import absolute Windows paths. Translate that
// spelling to a file URL; never transform source, assertions or the freeze.
import { pathToFileURL } from 'node:url';
export function resolve(specifier, context, nextResolve) {
  return nextResolve(/^[A-Za-z]:[\\/]/.test(specifier) ? pathToFileURL(specifier).href : specifier, context);
}
