"""Restore gitignored build input from verified R3's public compiled resources.
No production configuration is changed; verify all output values after build.
Mappings: https://firebase.google.com/docs/android/google-services-plugin-and-file
"""
import hashlib, json, re, subprocess
from pathlib import Path
root = Path(__file__).resolve().parents[5]
apk = root / 'output/main-b5-device/before.apk'
assert hashlib.sha256(apk.read_bytes()).hexdigest() == 'f73bda837b86864bab74016656e4059c4bd6f3d7276dea2cf5fff08d022ab486'
dump = subprocess.check_output(['C:/Users/Joshua/AppData/Local/Android/Sdk/build-tools/36.0.0/aapt2.exe', 'dump', 'resources', str(apk)], text=True, encoding='utf-8')
values = dict(re.findall(r'resource [^\n]+ string/([^\n]+)\n\s+\(\) "([^"\n]+)"', dump))
keys = ['default_web_client_id','gcm_defaultSenderId','google_api_key','google_app_id','google_crash_reporting_api_key','google_storage_bucket','project_id']
assert all(values.get(key) for key in keys)
assert values['google_api_key'] == values['google_crash_reporting_api_key']
config = {
 'project_info': {'project_number': values['gcm_defaultSenderId'], 'project_id': values['project_id'], 'storage_bucket': values['google_storage_bucket']},
 'client': [{'client_info': {'mobilesdk_app_id': values['google_app_id'], 'android_client_info': {'package_name': 'com.rorasocial.app'}},
             'oauth_client': [{'client_id': values['default_web_client_id'], 'client_type': 3}], 'api_key': [{'current_key': values['google_api_key']}]}],
 'configuration_version': '1'
}
destination = root / 'rora-frontend/android/app/google-services.json'
assert not destination.exists(), 'Never overwrite an existing config'
destination.write_text(json.dumps(config,indent=2)+'\n',encoding='utf-8')
fingerprints = {key:hashlib.sha256(values[key].encode()).hexdigest() for key in keys}
(Path(__file__).parent/'firebase-resource-fingerprints.json').write_text(json.dumps(fingerprints,indent=2)+'\n',encoding='utf-8')
print('Restored ignored local build input; seven R3 resource fingerprints recorded; no values printed.')
