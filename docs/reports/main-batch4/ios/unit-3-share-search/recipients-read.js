// One authorized own-account safe GET; no delivery or profile mutation.
const response = await fetch('https://api.rorasocial.com/rora/main/feed/share/recipients?q=&limit=20', {credentials:'include',cache:'no-store'});
const data = await response.json();
return {at:new Date().toISOString(),status:response.status,cacheControl:response.headers.get('cache-control'),
  count:data.friends?.length,hasMore:data.hasMore,hasCursor:!!data.nextCursor,order:data.order,queryEmpty:data.query==='',
  friends:(data.friends||[]).map(friend=>({userId:friend.userId,hasProfilePicture:!!friend.profilePicture,profilePictureIsNull:friend.profilePicture===null,keys:Object.keys(friend)}))};
