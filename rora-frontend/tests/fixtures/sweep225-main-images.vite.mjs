import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
 if(env.command !== 'serve') throw Error('Image fixture is serve-only');
 const config=base(env);
 return {...config, plugins:[...config.plugins,{name:'local-main-images',enforce:'pre',
 load(id){if(id.endsWith('?sweepMainBase')) return execFileSync('git',['show','0bdad3c48746430ac9831d3b43605012b47fc335:rora-frontend/'+id.split('/rora-frontend/')[1].split('?')[0]],{encoding:'utf8'});},
 transform(code,id){if(id.replaceAll('\\','/').endsWith('/src/components/threadActions/attachmentSave.js'))return code.replace('export async function saveAttachmentToDevice(attachment) {','export async function saveAttachmentToDevice(attachment) { window.imageFixture.exports.push(attachment); return {ok:true}; } async function unusedTransfer(attachment) {');}
 }],server:{...config.server,host:'127.0.0.1',port:5222,strictPort:true,proxy:{}}};
};
