import {navigate,button,label,run,read} from './flow.mjs';
const [variant]=process.argv.slice(2);
navigate(variant);
button('Text');label('Title');run('text','Native recovery');run('key','BACK');label('Body');run('text','Retain native text.');button('Create resource');button('Check saved resource');
const proof=read('({text:document.querySelector("main").innerText,requests:window.__CP05_FIXTURE__.requests,operations:window.__CP05_FIXTURE__.operations()})');
if(proof.requests.filter(r=>r.method==='post').length!==1)throw Error('Unexpected resend');
run('shot','a16-'+variant.replaceAll(' ','-').toLowerCase());
process.stdout.write(JSON.stringify(proof));
