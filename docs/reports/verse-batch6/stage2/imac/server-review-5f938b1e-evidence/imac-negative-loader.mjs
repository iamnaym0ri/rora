export async function resolve(specifier,context,nextResolve){
 if(specifier.endsWith('/verseArch/verseService.js')) return {url:new URL('../../verseArch/imacNegativeVerseService.js',import.meta.url).href,shortCircuit:true};
 if(specifier.endsWith('/helpers/disposablePostgres.mjs')) return {url:new URL('./imac-embedded-pg.mjs',import.meta.url).href,shortCircuit:true};
 return nextResolve(specifier,context);
}
