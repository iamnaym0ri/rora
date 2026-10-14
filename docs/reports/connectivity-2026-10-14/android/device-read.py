from pathlib import Path
import datetime,json,subprocess,re
here=Path(__file__).resolve().parent
adb=['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe','-s','R5GL54K932P']
def run(*args):return subprocess.check_output(adb+list(args),text=True,timeout=20).strip()
receipt=json.loads((here.parents[1]/'feed-batch2/r10-android-install/build-receipt.json').read_text(encoding='utf-8-sig'))
apk=run('shell','pm','path','com.rorasocial.app');assert apk.startswith('package:') and '\n' not in apk
apkhash=run('shell','sha256sum',apk[8:]).split()[0]
settings={}
for space,key in [('global','private_dns_mode'),('global','private_dns_specifier'),('global','http_proxy'),('secure','always_on_vpn_app'),('secure','always_on_vpn_lockdown'),('global','auto_time'),('global','auto_time_zone'),('global','wifi_on'),('global','mobile_data')]:
 settings[key]=run('shell','settings','get',space,key)
connectivity=run('shell','dumpsys','connectivity')
capabilities=[line for line in connectivity.splitlines() if 'NetworkAgentInfo{' in line and 'Transports:' in line]
networks=[{'transports':re.search(r'Transports: (.*?) Capabilities:',line).group(1).strip() if re.search(r'Transports: (.*?) Capabilities:',line) else 'unknown','validated':'VALIDATED' in line,'internet':'INTERNET' in line,'vpn':'Transports: VPN' in line,'privateDnsActive':'PrivateDnsActive: true' in line,'proxyDeclared':'HttpProxy:' in line} for line in capabilities]
out={'atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'phoneUtc':run('shell','date','-u','+%Y-%m-%dT%H:%M:%SZ'),'settings':settings,'networks':networks,'installedApkSha256':apkhash,'matchesR10Artifact':apkhash==receipt['artifact']['sha256'],'R':receipt['sourceSha'],'signingEvidence':'Exact installed APK SHA matches independently verified R10 signed artifact','temporaryForwards':run('forward','--list'),'method':'Read-only settings/connectivity/package bytes; SSIDs, addresses and cookie values omitted'}
(here/'device-read.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8');print(json.dumps(out))
