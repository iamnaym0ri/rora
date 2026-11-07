"""Mac-only validation; never installs or contacts a phone. Run only after ios-build GO."""
import os,pathlib,subprocess,sys,json
root=pathlib.Path(__file__).resolve().parents[6]
work=root/'.b6-builds/platform-sweep-native226'; source=work/'source'; front=source/'rora-frontend'
node='/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin'
env={**os.environ,'PATH':node+':'+os.environ['PATH'],'RORA_RELEASE_CHANNEL':'release','RORA_APP_ID':'com.rorasocial.app','RORA_APP_NAME':'Rora','RORA_APP_VERSION':'1.0.0','RORA_APP_BUILD':'1','RORA_LINK_HOST':'app.rorasocial.com','VITE_BACKEND_URL':'https://api.rorasocial.com','VITE_MOBILE_SITE_ORIGIN':'https://rorasocial.com'}
commands={
 'dependencies':(['npm','ci','--no-audit','--no-fund'],front),
 'mobile':(['npm','run','build:mobile'],front),
 'sync':(['node','node_modules/@capacitor/cli/bin/capacitor','sync','ios'],front),
 'debug':(['xcodebuild','build','-project','App.xcodeproj','-scheme','App','-configuration','Debug','-destination','generic/platform=iOS','-derivedDataPath',str(work/'DerivedData'),'CODE_SIGNING_ALLOWED=NO','RORA_APP_ID=com.rorasocial.app','RORA_APP_NAME=Rora','RORA_APP_VERSION=1.0.0','RORA_APP_BUILD=1','RORA_LINK_HOST=app.rorasocial.com'],front/'ios/App')}
step=sys.argv[1];cmd,cwd=commands[step];log=work/(step+'.log')
with log.open('w') as out: result=subprocess.run(cmd,cwd=cwd,env=env,stdout=out,stderr=subprocess.STDOUT)
print(step, 'PASS' if result.returncode==0 else 'FAIL', 'log',log)
if result.returncode: print('\n'.join(log.read_text().splitlines()[-35:]))
sys.exit(result.returncode)
