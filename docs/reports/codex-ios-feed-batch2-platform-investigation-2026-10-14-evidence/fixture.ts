export function nativePacket(recipeKey='reader') {
 const id=recipeKey==='reader'?'reader-1':'showcase-1',verseId=recipeKey==='reader'?20:30;
 return { packetId:`recipe-packet-${id}`,packetType:'post',renderVariant:'standard',enterVerseUrl:`/verse/verse-${verseId}`,
 verse:{verseKey:'aesthetic_club',verseName:recipeKey==='reader'?'Field Notes':'North Wall',verseId,slug:`verse-${verseId}`,recipeKey,isSelfVerse:true},
 nav:{verseKey:`verse-${verseId}`,params:{verseId,recipeKey}},content:{contentId:id,contentType:'verse_post',contentKind:recipeKey==='reader'?'reader_work':'showcase_work',authorUsername:'rora'},
 meta:{createdAt:'2026-10-13T08:00:00Z',authorUserId:1001,isSaved:false},payload:{text:'Long readable text. '.repeat(500),stats:{likeCount:2,commentCount:1,shareCount:0},media:[],mediaPresentation:{contentKind:null,mediaItems:[]},
 extra:{recipeContent:{title:'Independent review work',excerpt:'Long readable text. '.repeat(500),statement:'A short statement',topic:'Research'},feedPresentation:{recipeKey,contentKind:recipeKey==='reader'?'reader_work':'showcase_work',bundleLabel:'Works',itemLabel:'work',layout:recipeKey==='reader'?'column':'gallery'}},
 actions:[{key:'like',endpoint:`/rora/main/feed/posts/${id}/like`,active:false},{key:'comment',endpoint:`/rora/main/feed/posts/${id}/interaction`},{key:'save',active:false},{key:'share',endpoint:'/rora/main/feed/share'},{key:'enter_verse',endpoint:`/verse/verse-${verseId}`}]} };
}
