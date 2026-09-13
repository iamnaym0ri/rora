export function discordImportRequested(req) {
 const intent=req?.session?.oauthIntent;
 return intent?.provider==='discord'&&intent.intent==='connect'&&intent.profileImport===true
  &&Number(intent.initiatingUserId)>0&&Number(intent.initiatingUserId)===Number(req.session?.user?.id);
}
export function discordScopes(importProfile=false) {
 return importProfile ? ['identify','email','connections'] : ['identify','email'];
}
export function mayReadDiscordConnections(req,grantedScopes) {
 return discordImportRequested(req)&&String(grantedScopes||'').split(/[\s,+]+/).includes('connections');
}
export function mayShowDiscordImport(row,relation) {
 if(row?.connector_key!=='discord'||relation==='self')return true;
 const audience=row.metadata?.importAudience||'self';
 return audience==='public'||(audience==='friends'&&relation==='friend');
}
