import {test,expect,vi} from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{}}));vi.mock('../shared/logger.js',()=>({logger:{info:vi.fn(),warn:vi.fn(),error:vi.fn()}}));
import {discordScopes,mayReadDiscordConnections,mayShowDiscordImport} from '../roraArch/contracts/discordImport.js';
import {buildConnectorCardView} from '../roraArch/contracts/connectorContract.js';
const req=()=>({session:{user:{id:1},oauthIntent:{provider:'discord',intent:'connect',initiatingUserId:1,profileImport:true}}});
test('identity linking has basic scopes; import additionally needs stored account-bound intent and actual grant',()=>{
 expect(discordScopes()).toEqual(['identify','email']);expect(discordScopes(true)).toContain('connections');
 expect(mayReadDiscordConnections(req(),'identify email connections')).toBe(true);
 expect(mayReadDiscordConnections(req(),'identify email')).toBe(false);
 const r=req();r.session.user.id=2;expect(mayReadDiscordConnections(r,'connections')).toBe(false);
 r.session.user.id=1;r.session.oauthIntent.profileImport=false;expect(mayReadDiscordConnections(r,'connections')).toBe(false);
});
// Release 2.2.18a (owner): the card follows the Linked accounts setting (the caller's linked_accounts_visibility check,
// whose database baseline keeps a new account's linked accounts to itself until the person chooses); a code-written
// default audience no longer hides it; an audience the person chose on the card itself still narrows it.
test('the Discord card follows the Linked accounts setting; only a chosen card audience narrows it',()=>{
 const row={connector_key:'discord',metadata:{importAudience:'self'}};
 for(const relation of ['self','friend','stranger','anonymous'])expect(mayShowDiscordImport(row,relation)).toBe(true);
 row.metadata={importAudience:'friends',importAudienceChosen:true};expect(mayShowDiscordImport(row,'friend')).toBe(true);expect(mayShowDiscordImport(row,'stranger')).toBe(false);
 row.metadata={importAudience:'self',importAudienceChosen:true};expect(mayShowDiscordImport(row,'friend')).toBe(false);expect(mayShowDiscordImport(row,'self')).toBe(true);
 row.metadata={importAudience:'public',importAudienceChosen:true};expect(mayShowDiscordImport(row,'stranger')).toBe(true);
});
test('public card projection excludes email, provider IDs and token fields',()=>{
 const row={connector_key:'discord',metadata:{identity:{displayName:'Fixture',email:'PRIVATE_EMAIL',externalId:'PRIVATE_ID',accessToken:'PRIVATE_TOKEN'},connections:[{type:'steam',name:'Fixture',id:'PRIVATE_ID'}]}};
 const value=JSON.stringify(buildConnectorCardView(row));expect(value).not.toMatch(/PRIVATE_/);expect(value).toContain('Fixture');
});
