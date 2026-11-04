"""Execute the exact input's screen_admission with isolated provider/IO recorders."""
import ast
import json
from pathlib import Path
import subprocess
import sys
repo=Path(__file__).resolve().parents[6]
sys.path.insert(0,str(repo/'embed-worker/proofs'))
from provider_gif_contract import setup, GIF, IMAGE
base='7b7ffd6c384a27fac384fd246d4a84fc632cc174'
source=subprocess.check_output(['git','show',base+':embed-worker/rora_embed_worker.py'],cwd=repo,text=True)
node=next(n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name=='screen_admission')
rec,ns,adm=setup([GIF,IMAGE],[GIF])
exec(compile(ast.Module(body=[node],type_ignores=[]),'input-worker','exec'),ns)
ns['screen_admission']((7,1,{}),adm)
assert rec['classified']==['provider','ordinary']
assert rec['fetched']==['provider','ordinary']
print(json.dumps({'base':base,'fixture':True,'classified':rec['classified'],'fetched':rec['fetched'],
                  'finding':'verified provider object still classified with ordinary attachment'}))
