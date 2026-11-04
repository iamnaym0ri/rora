import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
 if(env.command !== 'serve') throw Error('Aesthetic fixture is serve-only');
 const config=base(env);
 return {...config, plugins:[...config.plugins,{name:'local-aesthetic',enforce:'pre',
 load(id){if(id.endsWith('?sweepAestheticBase')) return execFileSync('git',['show','fa7226224afa79bfcc6d51c3f66894523f210c11:rora-frontend/'+id.split('/rora-frontend/')[1].split('?')[0]],{encoding:'utf8'});}
 }],server:{...config.server,host:'127.0.0.1',port:5224,strictPort:true,proxy:{}}};
};
