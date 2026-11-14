import {test,expect} from 'vitest';
import {needsProtectiveDefaults,applyAgePrivacyDefaults} from '../roraArch/contracts/agePrivacyDefaults.js';
const now=new Date('2026-09-12T12:00:00Z');
test('15/16/17 protected, exact 18th birthday adult, future/malformed/missing restrictive',()=>{
 for(const birth of ['2011-09-12','2010-09-12','2009-09-12','2008-09-13','2009-02-29','2027-01-01',null,''])expect(needsProtectiveDefaults(birth,now)).toBe(true);
 expect(needsProtectiveDefaults('2008-09-12',now)).toBe(false);
 expect(needsProtectiveDefaults('2008-02-29',new Date('2026-02-28T12:00Z'))).toBe(true);
 expect(needsProtectiveDefaults('2008-02-29',new Date('2026-03-01T12:00Z'))).toBe(false);
});
// Release 2.2.19 (owner, 14 Nov 2026: "allow taste learning for all accounts"): restated. Teen privacy still defaults
// restrictive; learning is no longer an age default (the Data & Learning switches keep their own defaults, on).
test('teen privacy defaults restrictive and learning keeps its own defaults; adult profile/contact unaffected, linked data private',()=>{
 const seed=()=>({privacy:{profileVisibility:'public',directMessagePolicy:'everyone'}});
 const teen=applyAgePrivacyDefaults(seed(),{birth_date:'2009-01-01'},now);
 expect(teen.privacy).toMatchObject({profileVisibility:'friends',directMessagePolicy:'friends',linkedAccountsVisibility:'self'});expect(teen.verseSystem).toBeUndefined();
 expect(applyAgePrivacyDefaults({verseSystem:{data:{allowTasteLearning:true}}},{birth_date:'2009-01-01'},now).verseSystem.data.allowTasteLearning).toBe(true);
 const adult=applyAgePrivacyDefaults(seed(),{birth_date:'1990-01-01'},now);expect(adult.privacy.profileVisibility).toBe('public');expect(adult.privacy.directMessagePolicy).toBe('everyone');expect(adult.verseSystem).toBeUndefined();
});
