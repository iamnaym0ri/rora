if(location.origin!=='capacitor://app.rorasocial.com')throw Error('Unexpected origin');
const results=[];
for(const path of ['/rora/main/me','/rora/main/legal/consent-status','/rora/main/feed/joined-verses?limit=10']){
 const started=performance.now();const response=await fetch('https://api.rorasocial.com'+path,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(7000)});
 let data;try{data=await response.json();}catch{data={};}
 results.push({path:path.split('?')[0],status:response.status,elapsedMs:Math.round(performance.now()-started),account:data.user?.id,acceptedAll:data.acceptedAll,packetCount:Array.isArray(data.packets)?data.packets.length:undefined,code:data.code,requestId:response.headers.get('x-request-id')});
}
return {at:new Date().toISOString(),R:'8de78a8b100e91055ed02401c9864bdb53af21c2',results,ui:{path:location.pathname,feedVisible:!!document.querySelector('.main-feed-section'),cards:document.querySelectorAll('.main-recipe-card,.main-post-card').length,accountGate:!!document.querySelector('[data-account-status]'),serviceModal:!!document.querySelector('.rora-service-dialog'),serviceResume:!!document.querySelector('.rora-service-resume:not([hidden])'),dialogs:document.querySelectorAll('[role=dialog]').length},scope:'Normal authenticated GETs from installed origin plus rendered Feed; no credential or action replay'};
