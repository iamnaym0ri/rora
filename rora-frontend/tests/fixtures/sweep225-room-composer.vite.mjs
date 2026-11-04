import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
 if(env.command!=='serve')throw Error('Room fixture is serve-only');
 const config=base(env);
 return {...config,plugins:[...config.plugins,{name:'local-room',enforce:'pre',load(id){if(id.endsWith('?roomBase'))return execFileSync('git',['show','ac2383af290fbfb7759c2a7248b657ed0276defc:rora-frontend/'+id.split('/rora-frontend/')[1].split('?')[0]],{encoding:'utf8'});}}],server:{...config.server,host:'127.0.0.1',port:5226,strictPort:true,proxy:{}}};
};
