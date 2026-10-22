import {command,read,save,scale,keyboard,capture} from './matrix.mjs';
await command('showcase:edit-statement','Edit wall statement');scale(200,'E-nr1-reproduce');
save('E-nr1-before',read(`({runtime:document.querySelector('.rora-verse-runtime')?.outerHTML.slice(0,500),field:document.querySelector('#sw-wall-statement')?.outerHTML})`));
for(let i=0;i<5;i++){
 await keyboard('E-nr1-corner-'+i,`document.querySelector('#sw-wall-statement')`,'.sw-phone');
 const present=read(`!!document.querySelector('#sw-wall-statement')`);save('E-nr1-corner-'+i+'-retained',{present});
 if(!present)break;
}
