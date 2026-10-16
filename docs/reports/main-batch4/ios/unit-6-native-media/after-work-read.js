// Read-only post-navigation check. Do not invoke the view endpoint.
const response=await fetch('https://api.rorasocial.com/verses/195/showcase/works/1943',{credentials:'include',cache:'no-store'});
const payload=await response.json();
return {at:new Date().toISOString(),status:response.status,workId:payload.work?.id,viewCount:payload.work?.viewCount,
 workImageKind:payload.work?.image?.kind,workImageSource:payload.work?.image?.src,
 navigationRequests:performance.getEntriesByType('resource').filter(r=>r.name.includes('/195/showcase/works/1943')||r.name.includes('verse-enter')).map(r=>({path:new URL(r.name).pathname,initiatorType:r.initiatorType,startTime:r.startTime,duration:r.duration}))};
