const digest = async data => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(x=>x.toString(16).padStart(2,'0')).join('');
const expected = {'/index.html':'7d888bc42871d1198e4dbd71b12a2f9d6df48386f43e6567031f88591ed4618c','/assets/index-CWBdMTGg.js':'8c4124ff2ac4325f9c168b3a878bb62e4dbee3d3c20a98fe06155670fc729189'};
const files=[];
for(const [path,sha256] of Object.entries(expected)) {
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
 try {const response=await fetch(path,{signal:controller.signal});if(!response.ok)throw Error('Local resource '+response.status);const data=await response.arrayBuffer();const actual=await digest(data);files.push({path,bytes:data.byteLength,sha256:actual,matchesExactR10:actual===sha256});}
 finally{clearTimeout(timer);}
}
return {atUtc:new Date().toISOString(),origin:location.origin,files,allMatch:files.every(f=>f.matchesExactR10),exactR:'661e7e18fcdbefe510989743f874a9d2d2e8748c',limit:'Entry HTML and main JS bytes plus prior full installed-resource/signature receipt; native executable not recopied in this incident.'};
