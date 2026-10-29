import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const serial='emulator-5562';
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s',serial,...args],{timeout:30000});
const tag=process.argv[2];
if(!['online','ready','offline','recovered','slow','retry'].includes(tag))throw Error('Unknown evidence label');
const root=new URL('.',import.meta.url);
writeFileSync(new URL(`emulator16k-${tag}.png`,root),adb('exec-out','screencap','-p'));
let hierarchyCaptured=false;
try{adb('shell','uiautomator','dump','/sdcard/sweep-window.xml');const xml=adb('shell','cat','/sdcard/sweep-window.xml');if(xml.includes('<hierarchy')){writeFileSync(new URL(`emulator16k-${tag}.xml`,root),xml);hierarchyCaptured=true;}}catch{}
const record={at:new Date().toISOString(),serial,tag,boot:adb('shell','getprop','sys.boot_completed').toString().trim(),screen:adb('shell','wm','size').toString().trim(),density:adb('shell','wm','density').toString().trim(),pageSize:Number(adb('shell','getconf','PAGE_SIZE').toString().trim()),wifiSetting:adb('shell','settings','get','global','wifi_on').toString().trim(),dataSetting:adb('shell','settings','get','global','mobile_data').toString().trim(),pid:adb('shell','pidof','com.rorasocial.app').toString().trim()};
record.hierarchyCaptured=hierarchyCaptured;
record.hierarchyLimit=hierarchyCaptured?null:'UiTestAutomationBridge returned a null root; no native target selected from a stale hierarchy';
writeFileSync(new URL(`emulator16k-${tag}.json`,root),JSON.stringify(record,null,2)+'\n');
process.stdout.write(JSON.stringify(record)+'\n');
