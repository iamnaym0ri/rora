// Retrieve the completed read-only asset check after inspector transport timeout.
const results=Object.keys(window).filter(k=>/^__wi_[0-9a-f]{10}$/.test(k)).map(key=>({key,value:window[key]})).filter(x=>x.value?.result?.R==='2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49');
return results;
