// Isolated in-memory response for native scroll evidence while production is still R1.
// No social mutation: intercept only GET of this owner's existing comment surface.
if (!window.__b5CommentOriginalOpen) {
 window.__b5CommentOriginalOpen=XMLHttpRequest.prototype.open;
 window.__b5CommentFixtureHits=0;
 XMLHttpRequest.prototype.open=function(method,url,...args){
  const result=window.__b5CommentOriginalOpen.call(this,method,url,...args);
  if(method.toUpperCase()==='GET' && new URL(url,location.href).pathname==='/rora/main/profile/verses/303/comments') {
   window.__b5CommentFixtureHits++;
   const body={commentAccess:'read_write',comments:Array.from({length:6},(_,i)=>({id:990001+i,verseId:303,userId:990001,body:`Isolated scroll fixture ${i+1}. This row exists only in device memory.`,displayName:'Fixture reader',username:'fixture-reader',createdAt:'2026-10-18T12:00:00Z'}))};
   Object.defineProperty(this,'responseText',{configurable:true,get:()=>JSON.stringify(body)});
   Object.defineProperty(this,'response',{configurable:true,get:()=>this.responseType==='json'?body:JSON.stringify(body)});
  }
  return result;
 };
}
window.dispatchEvent(new Event('focus'));
return {fixtureInstalled:true};
