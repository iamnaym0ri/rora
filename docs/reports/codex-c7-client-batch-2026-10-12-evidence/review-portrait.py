import hashlib, json, pathlib, plistlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parents[3]
BASE = 'afe687f6a2f644bf8d8d277c134998f3ec97de11'
SOURCE = '1d51afde6d55e21ca240e12a7ad254ca66c46d09'
PATH = 'rora-frontend/ios/App/App/Info.plist'
def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)
before = plistlib.loads(git('show', f'{BASE}:{PATH}'))
after = plistlib.loads(git('show', f'{SOURCE}:{PATH}'))
key = 'UISupportedInterfaceOrientations~iphone'
assert key not in before
assert after[key] == ['UIInterfaceOrientationPortrait']
assert {k: v for k, v in after.items() if k != key} == before
assert git('diff', '--name-only', BASE, SOURCE).decode().splitlines() == [PATH]
assert git('rev-parse', f'{SOURCE}^').decode().strip() == BASE
assert git('rev-parse', f'{SOURCE}:rora-frontend').decode().strip() == '715a5604ab60cde35267489b5d658b1dfeeea018'
git('diff', '--check', BASE, SOURCE)
result = {
    'reviewer': 'Android independent source review on Windows; not iMac self-review',
    'source': SOURCE, 'base': BASE, 'result': 'PASS_SOURCE_ONLY',
    'only_changed_file': PATH, 'only_added_key': key, 'added_value': after[key],
    'all_previous_plist_keys_equal': True,
    'generic_mask': after['UISupportedInterfaceOrientations'],
    'ipad_mask': after['UISupportedInterfaceOrientations~ipad'],
    'plist_sha256': hashlib.sha256(git('show', f'{SOURCE}:{PATH}')).hexdigest(),
    'reviewed_consumers': ['AppDelegate phone runtime mask', 'SceneDelegate scene creation',
                          'Capacitor CAPBridgeViewController generic plist lookup', 'Xcode Debug/Release INFOPLIST_FILE'],
    'limits': ['No Xcode/SDK compile on Windows', 'No iPhone first-frame or iOS27 native presentation proof',
               'Owner-estimated landscape duration is not frame timing', 'Does not fix fullscreen scroll position'],
    'sources': [
        'https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AboutInformationPropertyListFiles.html',
        'https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/iPhoneOSKeys.html',
    ],
}
pathlib.Path(__file__).with_name('portrait-independent-review.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf8')
print(json.dumps(result))
