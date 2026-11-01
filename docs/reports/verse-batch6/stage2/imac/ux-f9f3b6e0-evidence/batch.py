import runpy,sys,json,pathlib
E=pathlib.Path(__file__).resolve().parent
steps=json.loads(sys.argv[1])
for mode,value,name in steps:
 print('STEP '+name,flush=True)
 sys.argv=[str(E/'ux-step.py'),mode,value,name]
 runpy.run_path(str(E/'ux-step.py'),run_name='__main__')
