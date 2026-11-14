export function discordImportRequested(req) {
 const intent=req?.session?.oauthIntent;
 return (intent?.provider==='discord'&&intent.intent==='connect'&&intent.profileImport===true
  &&Number(intent.initiatingUserId)>0&&Number(intent.initiatingUserId)===Number(req.session?.user?.id))
  ||mobileDiscordImportRequested(req);
}
// Release 2.2.18 (owner item 7): the app's Discord "Import profile" is a mobile LINK attempt that recorded
// profileImport (mobileArch/handoffStore.js). The browser leg is anonymous, so the attempt record (server-written,
// never the query string) is the authority: req.session.mobileTrialOAuth on the start leg, req.mobileTrialContext
// (request-scoped) on the callback. The link itself is made later by the app's signed-in session.
export function mobileDiscordImportRequested(req) {
 const ctx=req?.mobileTrialContext||req?.session?.mobileTrialOAuth;
 return ctx?.intent==='link'&&ctx?.provider==='discord'&&ctx?.profileImport===true&&Number(ctx?.linkUserId)>0;
}
// A Discord round trip that links an account (web Connect, or the app's link): its profile is kept for the owner's
// connector card even without an import (2.2.18 item 7: a plain link shows on the owner's own connector).
export function discordLinkRequested(req) {
 const intent=req?.session?.oauthIntent;
 const ctx=req?.mobileTrialContext||req?.session?.mobileTrialOAuth;
 return (intent?.provider==='discord'&&intent.intent==='connect')||(ctx?.intent==='link'&&ctx?.provider==='discord');
}
export function discordScopes(importProfile=false) {
 return importProfile ? ['identify','email','connections'] : ['identify','email'];
}
export function mayReadDiscordConnections(req,grantedScopes) {
 return discordImportRequested(req)&&String(grantedScopes||'').split(/[\s,+]+/).includes('connections');
}
// Release 2.2.18a (owner, 14 Nov: "discord connected status along with pfp should be visible to others and the user
// can set it to private in settings"): the Discord card follows the person's Linked accounts setting, which the caller
// checks (linked_accounts_visibility) and which is the one control Settings offers. Before, a second, Discord-only
// audience (importAudience, written "self" by the code and settable nowhere) kept the card from everyone else even when
// the person had chosen to show linked accounts. An audience the person sets on the card itself (importAudienceChosen)
// still narrows it.
export function mayShowDiscordImport(row,relation) {
 if(row?.connector_key!=='discord'||relation==='self')return true;
 const chosen=row.metadata?.importAudienceChosen===true?row.metadata?.importAudience:null;
 if(!chosen)return true;
 return chosen==='public'||(chosen==='friends'&&relation==='friend');
}
