import original from '../../../vite.config.js';
export default env=>({...original(env),envDir:new URL('./empty-env',import.meta.url).pathname,cacheDir:'/tmp/rora-fb3-exact-review-vite-cache',server:{host:'127.0.0.1',port:4187,strictPort:true,proxy:{}}});
