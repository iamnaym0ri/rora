import base from '../../vite.config.js';
export default env => {
  if(env.command !== 'serve') throw Error('Image fixture is serve-only');
  const config=base(env);
  return {...config, plugins:[...config.plugins, {name:'local-image-transfer',enforce:'pre',transform(code,id){
    if(id.replaceAll('\\','/').endsWith('/src/components/threadActions/attachmentSave.js')) return code.replace('export async function saveAttachmentToDevice(attachment) {', 'export async function saveAttachmentToDevice(attachment) { window.imageFixture.exports.push(attachment); return { ok: true }; } async function unusedTransfer(attachment) {');
  }}], server:{...config.server,host:'127.0.0.1',port:5219,strictPort:true,proxy:{}}};
};
