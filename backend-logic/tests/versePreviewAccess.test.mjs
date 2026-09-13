import { describe, it, expect, vi } from 'vitest';
import { versePreviewAccess, invitationPreview, privatePreviewCache } from '../verseArch/contracts/versePreviewAccess.js';
const verse={verse_id:10,owner_user_id:1,status:'active',visibility:'invite_only',slug:'fixture',compiled_payload:{name:'Fixture',secret:'never'},builder_config:{authorDescription:'secret'}};
const invite={verse_id:10,expires_at:'2030-01-01',use_count:0,max_uses:1};
const access=(extra={})=>versePreviewAccess({verse,membership:async()=>null,...extra});
it('anonymous, outsider and removed member get no projection; owner/current member authorized',async()=>{
 for(const userId of [null,2,3]) expect(await access({userId})).toBe('denied');
 expect(await access({userId:1})).toBe('full');expect(await access({userId:2,membership:async()=>({id:1})})).toBe('full');
});
it('valid invitation is scoped, current and restricted to the allowlist',async()=>{
 expect(await access({invite})).toBe('invitation');
 for(const changes of [{verse_id:11},{expires_at:'2020-01-01'},{expires_at:'bad'},{revoked_at:'today'},{use_count:1},{recipient_user_id:7}]) expect(await access({invite:{...invite,...changes},userId:2})).toBe('denied');
 expect(invitationPreview(verse)).toEqual({verse:{verse_id:10,slug:'fixture',name:'Fixture',template_key:undefined,visibility:'invite_only',status:'active',is_predefined:false},showcase:{title:'Fixture'},viewer:{authenticated:false,isMember:false,isOwner:false,cta:'invite_required'}});
});
it('archived and dormant visitors denied; public and link-only work; visibility change takes effect immediately',async()=>{
 for(const status of ['archived','discarded','provisioning','dormant']) expect(await access({verse:{...verse,status},invite})).toBe('denied');
 for(const visibility of ['public','unlisted']) expect(await access({verse:{...verse,visibility}})).toBe('full');
 expect(await access({verse:{...verse,visibility:'private'}})).toBe('denied');
 await expect(access({userId:2,membership:async()=>{throw Error('unavailable');}})).rejects.toThrow();
});
it('all responses prohibit viewer-dependent shared caching',()=>{const res={set:vi.fn(),vary:vi.fn()};privatePreviewCache(res);expect(res.set).toHaveBeenCalledWith('Cache-Control','private, no-store');expect(res.set).toHaveBeenCalledWith('CDN-Cache-Control','no-store');expect(res.vary).toHaveBeenCalledWith('Cookie');});
