if(location.origin!=='capacitor://b6-reader-fixture.local'||!window.__B6_DEVICE_FIXTURE__)throw Error('fixture only');
const m=await import('/assets/vendor-CepXsr3e.js');const api=Object.values(m).find(x=>typeof x==='function'&&x.defaults&&typeof x.defaults.adapter==='function');const prior=api.defaults.adapter;
const initial=await prior({url:'/verses/9611/rooms',method:'get'});const rooms=structuredClone(initial.data.rooms);const trace=window.__CP0607_FULL_HUB__={rooms,requests:[]};
api.defaults.adapter=async c=>{const p=new URL(c.url,location.href).pathname;const method=(c.method||'get').toLowerCase();const body=typeof c.data==='string'?JSON.parse(c.data):c.data;
 const channel=p.match(/^\/verses\/9611\/channels\/(\d+)$/),room=p.match(/^\/verses\/9611\/rooms\/(\d+)$/);
 if(p==='/verses/9611/rooms'&&method==='get'){trace.requests.push({method,path:p,freshRooms:structuredClone(rooms)});return {data:{rooms:structuredClone(rooms)},status:200,statusText:'',headers:{},config:c};}
 if((channel||room)&&method==='patch'){const item=channel?rooms.flatMap(r=>r.channels).find(x=>x.id===Number(channel[1])):rooms.find(x=>x.id===Number(room[1]));if(!item)throw Error('unknown fixture subject');Object.assign(item,body);trace.requests.push({method,path:p,body,after:structuredClone(item)});return {data:{[channel?'channel':'room']:structuredClone(item)},status:200,statusText:'',headers:{},config:c};}
 return prior(c);
};return {roomCount:rooms.length,scope:'Synthetic9611 rooms/channel PATCH + fresh GET only; other traffic prior deny-default'};
