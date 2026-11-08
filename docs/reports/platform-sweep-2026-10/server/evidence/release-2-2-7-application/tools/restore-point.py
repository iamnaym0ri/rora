# Release 2.2.7 retarget of release-2-2-6-application/tools/restore-point.py (c7e3b831...): evidence path, and an output label (argv[1], default p0/restore-point) so P0 and the pre-46 read are kept apart. Read-only.
from pathlib import Path
import subprocess,json,sys
remote=r'''
import json,pathlib,subprocess,datetime
c=json.loads(pathlib.Path('/etc/rora-recovery/config.json').read_text())
s=json.loads(pathlib.Path(c.get('statusFile','/var/lib/rora-recovery/status.json')).read_text())
point=s.get('point');f=pathlib.Path(c['destination'])/point
o=c['offhost']
r=subprocess.run(['rclone','--config',o.get('rcloneConfig','/etc/rora-recovery/rclone.conf'),'lsjson',o['rcloneRemote'],'--files-only'],text=True,capture_output=True)
if r.returncode: print(json.dumps({'pass':False,'error':'offsite_listing_failed'}));raise SystemExit(1)
rows=[{'name':x['Name'],'bytes':x['Size'],'modifiedAt':x['ModTime']} for x in json.loads(r.stdout) if x['Name'].endswith('.cms')]
status={k:s.get(k) for k in ['state','completedAt','bytes','objects','point','destinationMode','offhost','review','retention']}
local={'name':point,'exists':f.is_file(),'bytes':f.stat().st_size if f.is_file() else None}
passed=s['state']=='succeeded' and not s.get('review',{}).get('required') and local['bytes']==s['bytes'] and s.get('offhost',{}).get('verified')=='download' and any(x['name']==point and x['bytes']==s['bytes'] for x in rows)
print(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'status':status,'local':local,'offsite':{'count':len(rows),'points':rows},'pass':passed}))
'''
r=subprocess.run(['ssh','-o','BatchMode=yes','-o','ConnectTimeout=15','-o','IdentitiesOnly=yes','-i','/home/iamnaym0ri/.ssh/rora_vps_migration','ubuntu@100.115.119.16','sudo -n python3 -'],input=remote,capture_output=True,text=True)
if r.returncode: print('Restore-point read failed; no backup was changed');raise SystemExit(r.returncode)
d=json.loads(r.stdout)
base=Path('/home/iamnaym0ri/rora-ps-release22/wt/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-7-application')
(base/((sys.argv[1] if len(sys.argv)>1 else 'p0/restore-point')+'.json')).write_text(json.dumps(d,indent=2)+'\n')
print(json.dumps({'pass':d['pass'],'point':d['local']['name'],'localBytes':d['local']['bytes'],'offsitePoints':d['offsite']['count'],'verified':d['status']['offhost']['verified']}))
if not d['pass']:raise SystemExit(1)
