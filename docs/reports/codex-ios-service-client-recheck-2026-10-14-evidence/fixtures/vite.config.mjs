import original from '../../../vite.config.js';
import {fileURLToPath} from 'node:url';
export default env=>({...original(env),envDir:fileURLToPath(new URL('./empty-env',import.meta.url)),cacheDir:fileURLToPath(new URL('./node_modules/.vite-cache',import.meta.url)),server:{...original(env).server,host:'127.0.0.1',port:4186,strictPort:true}});
