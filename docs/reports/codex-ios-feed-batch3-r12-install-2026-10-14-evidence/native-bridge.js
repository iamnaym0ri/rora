if (location.origin !== 'capacitor://app.rorasocial.com') throw Error('Unexpected app origin');
const cap=window.Capacitor;
const header=cap?.PluginHeaders?.find(x=>x.name==='RoraDevice');
if(!header?.methods?.some(x=>x.name==='networkPathStatus')) throw Error('Installed bridge method absent');
const started=performance.now();
const result=await Promise.race([cap.nativePromise('RoraDevice','networkPathStatus',{}),new Promise((_,reject)=>setTimeout(()=>reject(Error('Bridge deadline exceeded')),1500))]);
if(typeof result?.noNetworkPath!=='boolean') throw Error('Unexpected bridge result');
return {at:new Date().toISOString(),origin:location.origin,R:'8de78a8b100e91055ed02401c9864bdb53af21c2',methodRegistered:true,result:{noNetworkPath:result.noNetworkPath},elapsedMs:Math.round(performance.now()-started),browserOnline:navigator.onLine,observation:'Installed native bridge; current real network path only. No network settings change or offline simulation.'};
