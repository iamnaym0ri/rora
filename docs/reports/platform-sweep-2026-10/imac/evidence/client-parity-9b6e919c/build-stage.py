import os,sys,pathlib,subprocess
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-client-parity-9b6e919c')
S=A/'source';F=S/'rora-frontend';E=pathlib.Path(__file__).resolve().parent
node=pathlib.Path('/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin')
env={**os.environ,'PATH':str(node)+':'+os.environ['PATH'],'RORA_RELEASE_CHANNEL':'release','RORA_APP_ID':'com.rorasocial.app','RORA_APP_NAME':'Rora','RORA_APP_VERSION':'1.0.0','RORA_APP_BUILD':'1','RORA_LINK_HOST':'app.rorasocial.com','VITE_BACKEND_URL':'https://api.rorasocial.com','VITE_MOBILE_SITE_ORIGIN':'https://rorasocial.com'}
stage=sys.argv[1]
commands={
 'npm-ci':(['npm','ci','--no-audit','--no-fund'],F),
 'mobile-build':(['npm','run','build:mobile'],F),
 'cap-sync':(['node','node_modules/@capacitor/cli/bin/capacitor','sync','ios'],F),
 'xcode-build':(['xcodebuild','build','-project','App.xcodeproj','-scheme','App','-configuration','Debug','-destination','generic/platform=iOS','-derivedDataPath',str(A/'DerivedData'),'-allowProvisioningUpdates','RORA_APP_ID=com.rorasocial.app','RORA_APP_NAME=Rora','RORA_APP_VERSION=1.0.0','RORA_APP_BUILD=1','RORA_LINK_HOST=app.rorasocial.com'],F/'ios/App'),
 'simulator-build':(['xcodebuild','build','-project','App.xcodeproj','-scheme','App','-configuration','Debug','-destination','generic/platform=iOS Simulator','-derivedDataPath',str(A/'SimulatorDerivedData'),'CODE_SIGNING_ALLOWED=NO','RORA_APP_ID=com.rorasocial.app','RORA_APP_NAME=Rora','RORA_APP_VERSION=1.0.0','RORA_APP_BUILD=1','RORA_LINK_HOST=app.rorasocial.com'],F/'ios/App'),
 'launcher-tests':(['node','--test','tests/contracts/verseCommandPanel.launcherOptOut.test.mjs'],F)
}
cmd,cwd=commands[stage]
with (S/(stage+'.log')).open('w') as log:
 r=subprocess.run(cmd,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT)
print(stage+': '+('PASS' if r.returncode==0 else 'FAIL')+'; log '+str(S/(stage+'.log')))
if r.returncode: print('\n'.join((S/(stage+'.log')).read_text().splitlines()[-35:]))
sys.exit(r.returncode)
