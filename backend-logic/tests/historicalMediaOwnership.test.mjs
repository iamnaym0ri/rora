import {expect,test} from 'vitest';import {corroborateHistoricalOwner as owner} from '../mediaArch/historicalMediaOwnership.js';
const object=(key,author='41')=>({bucket:'rora-media',objectKey:key,sources:[{domain:'post',owner:author}]});
test('server path and authored row must independently agree',()=>{expect(owner(object('shell/posts/41/x.png'))).toBe('41');expect(owner(object('shell/posts/42/x.png'))).toBeNull();expect(owner(object('somewhere/41/x.png'))).toBeNull();});
test('shared references do not transfer ownership; independent seed paths are never inferred',()=>{const o=object('users/41/pfp/x.png');o.sources.push({domain:'persona',owner:'42'});expect(owner(o)).toBe('41');expect(owner(object('aesthetic-seeds/aesthetics/x.png'))).toBeNull();});
test('persona paths need a current persona/account mapping plus authored reference',()=>{expect(owner(object('verse/aesthetics/profile/4/pfp/x.png'),new Map([['4','41']]))).toBe('41');expect(owner(object('verse/aesthetics/profile/4/pfp/x.png'))).toBeNull();expect(owner({...object('shell/posts/41/x'),sources:[]})).toBeNull();});

test('legacy migration path encodes source row identity, never an account guess',()=>{const o=object('legacy/shell/posts/100/image.jpg');o.sources[0].id='100';expect(owner(o)).toBe('41');o.sources[0].id='41';expect(owner(o)).toBeNull();});

test('DM thread folder alone grants nothing; authenticated upload provenance is required',()=>{const o=object('verse/aesthetics/dm/thread/file.png');o.sources=[{domain:'verse_dm',owner:'41',durableUpload:false}];expect(owner(o)).toBeNull();o.sources[0].durableUpload=true;expect(owner(o)).toBe('41');});
