// Redirect only the Docker launcher; real source and test assertions unchanged.
export async function resolve(specifier,context,nextResolve){
 if(specifier.endsWith('/helpers/disposablePostgres.mjs')) return {url:new URL('./imac-embedded-pg.mjs',import.meta.url).href,shortCircuit:true};
 return nextResolve(specifier,context);
}
