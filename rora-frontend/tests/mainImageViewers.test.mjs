import test from 'node:test';
import assert from 'node:assert/strict';
import { postImageVerseId, postImageScope, galleryVideo } from '../src/components/media/postImageScope.js';
import { sourceFunction } from './contracts/cpSourceHarness.mjs';

test('placement preserves explicit Verse authority and refuses malformed identity', () => {
  for (const id of [81, '81']) assert.equal(postImageVerseId({ verse: { verseId: id } }, true), 81);
  for (const id of [0, -1, '', '81x', true, 2.5, Number.MAX_SAFE_INTEGER + 1]) assert.equal(postImageVerseId({ verseId: id }, true), 0);
  for (const post of [{verse:{}},{verseSlug:'aesthetic'},{content:{contentType:'verse_post'}},{content:{contentType:'reader_work'}}]) assert.equal(postImageVerseId(post, true), 0);
  assert.equal(postImageVerseId({}), 0);
  assert.equal(postImageVerseId({}, true), null);
  assert.equal(postImageVerseId({content:{contentType:'post'}}), null);
});
test('same URL never equates distinct post, Verse or profile scopes', () => {
  const first = postImageScope({id:1}, 81, 'profile:1');
  for (const tuple of [[{id:2},81,'profile:1'],[{id:1},82,'profile:1'],[{id:1},81,'profile:2']]) assert.notEqual(first,postImageScope(...tuple));
});

const path = 'main/sections/ProfileSection.jsx';
function viewer(extra = {}) {
  return sourceFunction(path, 'renderPhonePostViewer', {isPhone:true,phonePostViewerOpen:true,phoneViewerPostKey:'42',
    phoneViewerScopeRef:{current:{targetUserId:30,account:1}},targetUserId:30,nativeSessionBoundary:{current:n=>n===1},
    orderedFocusedPosts:[{id:43,mediaUrls:['https://example.test/43.png']}],
    postMediaView:post=>({unavailable:post?.moderation?.moderationState==='removed'}), postMediaIndexByPostId:{},
    normalizeVideoMeta:()=>null, isVideoUrl:()=>false,closePhonePostViewer:()=>{},scrollFocusedPostMediaTo:()=>{},
    PhoneOverlayPortal:'portal',PostImageGallery:'gallery',ProtectedImage:'image',ProtectedVideo:'video',ChevronLeft:'left',ChevronRight:'right',
    phoneViewerStripRef:{},syncFocusedCarouselIndex:()=>{},shiftPhoneViewerMedia:()=>{},
    React:{createElement:(type,props,...children)=>({type,props,children})}, ...extra})();
}
test('retired Profile image selection never falls through to first unrelated post',()=>assert.equal(viewer(),null));
test('Profile account retirement closes selection even before parent rerender',()=>assert.equal(viewer({nativeSessionBoundary:{current:()=>false},orderedFocusedPosts:[{id:42,mediaUrls:['x']}]}),null));
test('Profile target change cannot show prior image selection',()=>assert.equal(viewer({targetUserId:31,orderedFocusedPosts:[{id:42,mediaUrls:['x']}]}),null));
test('known removal cannot open image gallery',()=>assert.equal(viewer({orderedFocusedPosts:[{id:42,mediaUrls:['x'],moderation:{moderationState:'removed'}}]}),null));
test('selected Profile image passes its exact restriction and index, not content ordering',()=>{
  const result=viewer({orderedFocusedPosts:[{id:43,mediaUrls:['other']},{id:42,imageVerseId:81,mediaUrls:['first','second']}],postMediaIndexByPostId:{42:1}});
  assert.ok(result); assert.equal(result.props.verseId,81);assert.equal(result.props.startIndex,1);
});

test('closed Profile selection remains closed',()=>assert.equal(viewer({phonePostViewerOpen:false}),null));
test('empty Profile list has no image viewer',()=>assert.equal(viewer({orderedFocusedPosts:[]}),null));

test('typed protected video without extension retains video controls',()=>{assert.equal(galleryVideo({url:'https://example.test/content/1',type:'video/mp4'}),true);assert.equal(galleryVideo({url:'https://example.test/content/1',type:'image/png'}),false);});
