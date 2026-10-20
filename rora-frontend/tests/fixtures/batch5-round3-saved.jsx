import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import ProfileVerseLibrary from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';

const user = { id: 999, username: 'fixture' }, noop = () => {};
const params = new URLSearchParams(location.search);
const own = params.get('own') !== '0', media = params.has('media');
const recipe = params.get('recipe') || (media ? 'aesthetics' : 'reader');
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="#543b6a"/></svg>');
const packet = { packetId:'fixture-9991', packetType: media ? 'media' : 'post',
  verse:{verseId:999,verseKey:recipe,recipeKey:recipe,verseName:'Fixture Verse'},
  content:{contentId:'9991',contentType:media?'verse_post':'reader_post',authorUsername:'fixture-author'},
  meta:{authorUserId:880,isSaved:own},payload:{text:'Isolated saved work',media:media?[{url:image,kind:'image'}]:[],
    mediaPresentation:{mediaItems:media?[{url:image,kind:'image'}]:[]},extra:{recipeContent:{title:'Fixture work',excerpt:'Fixture excerpt'}},stats:{likeCount:2,commentCount:3},actions:[]} };
nativeSessionBoundary.reset(user.id);
window.calls = []; window.saved = own; window.failSave = false;
window.holdPacket = params.has('delay');
let release;
window.releasePacket = () => { window.holdPacket = false; release?.(); };
axios.get = async url => {
  window.calls.push({method:'get',url});
  if (url.endsWith('/packet')) {
    if (window.holdPacket) await new Promise(resolve => { release = resolve; });
    return {data:{access:'member',packet:{...packet,meta:{...packet.meta,isSaved:window.saved}}}};
  }
  return {data:{}};
};
const save = async (method, url, body) => {
  window.calls.push({method,url,body});
  window.saved = method === 'put' ? body.saved : !window.saved;
  if (window.failSave) throw Error('Isolated lost acknowledgment');
  return {data:{saved:window.saved}};
};
axios.put = (url, body) => save('put',url,body);
axios.post = (url, body) => {
  if (url === '/rora/main/saved/toggle') return save('post',url,body);
  throw Error('No live mutation allowed in fixture');
};
function Fixture() {
  const [height, setHeight] = useState(0);
  // Delayed content growth exercises the actual observer, without changing a renderer.
  window.growFixtureContent = () => setHeight(220);
  return <MainContext.Provider value={{user,openProfileForUser:noop,openProfileByUsername:noop}}><UserModerationProvider>
    <main className="main-shell-root is-phone" style={{minHeight:'100vh',background:'#000',color:'#fff'}}>
      <ProfileVerseLibrary mode="saved" viewer={user} owner={{userId:own?999:888}}
        savedItems={[{id:'fixture-save',contentId:'9991',contentType:packet.content.contentType,sourceVerseKey:packet.verse.verseKey,mediaSnapshot:{packet}}]} />
      <style>{`.main-shared-verse-content::after { content: ''; display: block; height: ${height}px; }`}</style>
    </main><AppNoticeHost />
  </UserModerationProvider></MainContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user,loading:false}}><Fixture /></AuthContext.Provider></BrowserRouter>);
