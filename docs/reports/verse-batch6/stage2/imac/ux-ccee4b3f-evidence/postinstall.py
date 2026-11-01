from phone import *
import runpy,sys
v=run(I,'start');(E/'wda-after-install.json').write_text(json.dumps(v,indent=2)+'\n')
run(I,'activate');time.sleep(2)
sys.argv=[str(E/'preserve-final.py'),'postinstall'];runpy.run_path(str(E/'preserve-final.py'),run_name='__main__')
sys.argv=[str(E/'verify-assets.py'),'ordinary'];runpy.run_path(str(E/'verify-assets.py'),run_name='__main__')
