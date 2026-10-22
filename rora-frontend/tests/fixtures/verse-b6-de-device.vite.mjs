import path from 'node:path';
import { readFileSync } from 'node:fs';
import { mergeConfig } from 'vite';
import device from './verse-b6-device.vite.mjs';
export default async context => mergeConfig(await device(context), {
  resolve: { alias: [{find:'./verse-b6-device-data.json',replacement:path.resolve('tests/fixtures/verse-b6-de-data.json')}] },
  plugins:[{name:'b6-gallery-fixture-art',generateBundle(){
    for(const [fileName,source]of Object.entries(JSON.parse(readFileSync('tests/fixtures/verse-b6-de-data.json','utf8')).assets))this.emitFile({type:'asset',fileName,source});
  }}],
});
