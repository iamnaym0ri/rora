// Retrieve the completed read-only asset check after inspector transport timeout.
const results=Object.keys(window).filter(k=>/^__wi_[0-9a-f]{10}$/.test(k)).map(key=>({key,value:window[key]})).filter(x=>x.value?.result?.R==='4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35');
return results;
