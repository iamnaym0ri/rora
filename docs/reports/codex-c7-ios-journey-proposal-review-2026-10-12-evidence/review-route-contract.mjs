import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {buildDeepLinkOrigin,deepLinkDestinationState,rememberDeepLinkOrigin} from '../../../src/main/utils/deepLinkReturn.js';
const source=readFileSync('src/main/messages/MessagesSection.jsx','utf8');
const marker='const enterVerseMessaging = useCallback(async (target) => {';const start=source.indexOf(marker)+marker.length;assert.ok(start>=marker.length);const end=source.indexOf('\n  }, [',start);const body=source.slice(start,end);
const results=[];
for(const [kind,row,expectedPath,query,extra] of [
 ['legacy',{verseKey:'aesthetics',verseId:1,threadId:'legacy-review',isPredefined:true},'/verse/aesthetics',{surface:'messaging',threadId:'legacy-review'},{verseId:1}],
 ['channel',{verseKey:'aesthetic_club',verseId:151,slug:'chatC',defaultSurface:'messages',threadId:'channel:34',surfaceKind:'channel',roomId:8,channelId:34},'/verse/chatC/messages',{room:'8',channel:'34'},{verseId:151,roomId:8,channelId:34}],
 ['discussion',{verseKey:'aesthetic_club',verseId:303,slug:'my-library',defaultSurface:'works',threadId:'work:3452',surfaceKind:'work_discussion',workId:'3452'},'/verse/my-library/works',{work:'3452'},{verseId:303,workId:'3452'}],
]){
 const calls=[];const intent={mode:'lookInto',threadId:row.threadId,instanceKey:row.verseId===1?'aesthetics':`v:${row.verseId}`,replyTargetSubaccountId:'9101',scrollAnchor:{id:'review-row',offset:-42}};
 const deps={lookIntoThread:row,isComingSoonVerse:()=>false,toast:{error:()=>assert.fail('unexpected error')},LOOK_INTO_MEDIUM:{CHANNEL:'channel',WORK_DISCUSSION:'work_discussion'},emitVerseEnter:async()=>{},rememberConversationReturn:()=>{calls.push('snapshot');return {state:{messageThreadReturn:intent}};},rememberDeepLinkOrigin,buildDeepLinkOrigin,deepLinkDestinationState,location:{pathname:'/main/messages',search:'?review=1',hash:''},navigate:(...args)=>calls.push(args)};
 await Function(...Object.keys(deps),`return async(target)=>{${body}}`)(...Object.values(deps))(row);
 assert.equal(calls[0],'snapshot');const [path,opts]=calls[1];const u=new URL(path,'http://local');assert.equal(u.pathname,expectedPath);for(const [k,v]of Object.entries(query))assert.equal(u.searchParams.get(k),v);for(const[k,v]of Object.entries(extra))assert.equal(opts.state[k],v);assert.deepEqual(opts.state.roraDeepLinkReturn.state.messageThreadReturn,intent);assert.equal(opts.state.roraDeepLinkReturn.path,'/main/messages?review=1');results.push({kind,pass:true,path,restoredIntent:intent,stateIds:extra});
}
writeFileSync('/Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/034-journey-review-evidence/independent-route-contract.json',JSON.stringify({scope:'Actual extracted callback with mock side effects; native renderer and physical behavior NOT certified',results},null,2)+'\n');process.stdout.write('3 actual-handler route/origin contracts passed\n');
