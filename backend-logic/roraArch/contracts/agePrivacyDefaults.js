import {validateBirthDate} from './birthdayPolicy.js';
export function needsProtectiveDefaults(birthDate,now=new Date()) {
 const result=validateBirthDate(birthDate,now);if(!result.valid)return true;
 const today=now.toISOString().slice(0,10);
 return Number(today.slice(0,4))-Number(birthDate.slice(0,4))-(today.slice(5)<birthDate.slice(5)?1:0)<18;
}
export function applyAgePrivacyDefaults(settings,user,now=new Date()) {
 // Linked provider data always starts private, including adult accounts.
 settings.privacy={...settings.privacy,linkedAccountsVisibility:'self'};
 if(needsProtectiveDefaults(user?.birth_date||user?.birthDate,now)){
  settings.privacy={...settings.privacy,profileVisibility:'friends',directMessagePolicy:'friends',friendRequestPolicy:'friends_of_friends'};
  settings.verseSystem={...settings.verseSystem,data:{...settings.verseSystem?.data,allowPersonalization:false,allowTasteLearning:false,allowCooccurrenceLearning:false}};
 }
 return settings;
}
