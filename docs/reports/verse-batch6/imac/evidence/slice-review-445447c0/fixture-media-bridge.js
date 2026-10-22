// DEV FIXTURE ONLY: its generated access receipts use Android's HTTPS origin.
// Map this one synthetic byte endpoint to the installed iOS fixture origin.
// Production hosts/URLs and all other external network paths remain refused.
if(location.origin!=='capacitor://b6-reader-fixture.local'||!window.__B6_DEVICE_FIXTURE__)throw Error('isolated fixture only');
if(!window.__B6_DEVICE_FIXTURE__.iosMediaBridge){
 const previous=window.fetch;
 window.fetch=(input,init)=>{const u=new URL(typeof input==='string'?input:input.url,location.href);if(u.origin==='https://b6-reader-fixture.local'&&/^\/verses\/\d+\/channel-hub\/messages\/[^/]+\/attachments\/[^/]+\/bytes$/.test(u.pathname)){window.__B6_DEVICE_FIXTURE__.requests.push({method:'IOS_FIXTURE_BYTES_BRIDGE',path:u.pathname});return previous(location.origin+u.pathname,init);}return previous(input,init);};
 window.__B6_DEVICE_FIXTURE__.iosMediaBridge=true;
}
return {isolatedOrigin:location.origin,syntheticBytesBridge:true};
