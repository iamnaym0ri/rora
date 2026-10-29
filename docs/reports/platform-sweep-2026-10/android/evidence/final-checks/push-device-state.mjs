import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'});
const permission=adb('shell','dumpsys','package','com.rorasocial.app');
const appops=adb('shell','cmd','appops','get','com.rorasocial.app','POST_NOTIFICATION');
// Never persist or print notification bodies, tokens, contacts or unrelated records.
const notifications=adb('shell','dumpsys','notification');
const start=notifications.indexOf('Notification List:');
const tail=start<0?'':notifications.slice(start+'Notification List:'.length);
const boundary=tail.search(/\n\s*(?:Enqueued Notification List:|Snoozed notifications:|Ranking Config:|Notification listeners:)/);
const active=boundary<0?'':tail.slice(0,boundary);
const result={at:new Date().toISOString(),proof:'read-only physical Android system metadata',postNotificationsGranted:/android\.permission\.POST_NOTIFICATIONS: granted=true/.test(permission),appOpsMode:appops.match(/(?:POST_NOTIFICATION:|Default mode:)\s*(allow|deny|ignore|default)/)?.[1]||'unparsed',activeSectionParsed:start>=0&&boundary>=0,roraActiveRecordCount:(active.match(/NotificationRecord\([^\n]*pkg=com\.rorasocial\.app\b/g)||[]).length,rawNotificationDataSaved:false,limit:'Permission/current OS inventory only; no new push event generated or delivery latency measured'};
writeFileSync(new URL(process.argv[2]||'push-device-state.json',import.meta.url),JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify(result)+'\n');
