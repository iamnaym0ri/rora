// Untrusted import URLs only. Trusted Supabase/storage traffic has its own path.
import http from 'node:http';import https from 'node:https';import {lookup as dnsLookup} from 'node:dns/promises';import {BlockList,isIP} from 'node:net';
const denied4=new BlockList();for(const [ip,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]])denied4.addSubnet(ip,prefix,'ipv4');
const global6=new BlockList();global6.addSubnet('2000::',3,'ipv6');const denied6=new BlockList();for(const [ip,prefix] of [['2001::',23],['2001:db8::',32],['2002::',16]])denied6.addSubnet(ip,prefix,'ipv6');
export const isPublicAddress=address=>isIP(address)===4?!denied4.check(address,'ipv4'):isIP(address)===6&&global6.check(address,'ipv6')&&!denied6.check(address,'ipv6');
const forbidden=()=>Object.assign(Error('External asset destination is not allowed'),{code:'external_asset_destination_denied'});
export async function publicAssetDestination(input,{lookup=dnsLookup}={}){
 let url;try{url=new URL(input);}catch{throw forbidden();}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.hash||url.port&&!['80','443'].includes(url.port))throw forbidden();
 const hostname=url.hostname.replace(/^\[|\]$/g,'');const addresses=isIP(hostname)?[{address:hostname,family:isIP(hostname)}]:await lookup(hostname,{all:true,verbatim:true});
 if(!addresses.length||addresses.some(row=>!isPublicAddress(row.address)))throw forbidden();return{url,address:addresses[0]};
}
export async function fetchPublicAsset(input,{method='GET',headers={},maxBytes=12*1024*1024,timeoutMs=15000,lookup=dnsLookup,request}={}){
 if(!['GET','HEAD'].includes(method))throw forbidden();const deadline=Date.now()+Math.min(30000,timeoutMs);let current=input;
 for(let redirects=0;redirects<=3;redirects++){
  const remaining=deadline-Date.now();if(remaining<=0)throw Error('external_asset_timeout');
  const {url,address}=await publicAssetDestination(current,{lookup});
  const response=await new Promise((resolve,reject)=>{
   const transport=request||(url.protocol==='https:'?https.request:http.request);
   const req=transport(url,{method,agent:false,headers:{Accept:headers.Accept||'*/*','Accept-Encoding':'identity','User-Agent':'Rora-Asset-Import/1'},lookup:(_host,options,done)=>options?.all?done(null,[address]):done(null,address.address,address.family)},res=>{
    if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){res.resume();resolve({redirect:new URL(res.headers.location,url).href});return;}
    if(Number(res.headers['content-length'])>maxBytes){res.destroy();reject(Error('external_asset_size_limit'));return;}
    let bytes=0;const chunks=[];res.on('data',chunk=>{bytes+=chunk.length;if(bytes>maxBytes){res.destroy();reject(Error('external_asset_size_limit'));}else chunks.push(chunk);});res.on('error',reject);res.on('end',()=>resolve(new Response(method==='HEAD'?null:Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
   });
   const timer=setTimeout(()=>req.destroy(Error('external_asset_timeout')),Math.max(1,deadline-Date.now()));req.on('close',()=>clearTimeout(timer));req.on('error',reject);req.end();
  });
  if(!response.redirect)return response;current=response.redirect;
 }
 throw Error('external_asset_redirect_limit');
}
