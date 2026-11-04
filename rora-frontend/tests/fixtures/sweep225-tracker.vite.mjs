import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
 if(env.command!=='serve')throw Error('Tracker fixture is serve-only');
 const config=base(env);
 return {...config,plugins:[...config.plugins,{name:'local-tracker',enforce:'pre',load(id){if(id.endsWith('?sweepTrackerBase'))return execFileSync('git',['show','77c01c69067a907482308e00057c732771204f74:rora-frontend/'+id.split('/rora-frontend/')[1].split('?')[0]],{encoding:'utf8'});}}],server:{...config.server,host:'127.0.0.1',port:5225,strictPort:true,proxy:{}}};
};
