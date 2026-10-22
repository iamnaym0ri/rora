from matrix import *
import sys
palette=sys.argv[1];prefix='E-chooser-'+palette
run(I,'screenshot',str(A/'private'/(prefix+'-fresh-cancel.png')))
head=run(I,'find','--label','Hang a new work')['elements'];menu=run(I,'find','--label','Photo Library')['elements'];assert head and menu
r=head[0]['rect'];x=r['x']+r['width']/2;y=r['y']+r['height']/2
assert all(y<m['rect']['y'] for m in menu) and run(I,'app-state')['state']==4
result=run(I,'tap',str(x),str(y));time.sleep(.3)
assert not run(I,'find','--label','Photo Library')['elements']
save(prefix+'-native-cancel',{'method':'Native outside-popover dismissal on freshly located noninteractive heading','freshHeading':head,'freshMenu':menu,'input':result,'noFileSelected':True})
reset_bridge()
r=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'e-chooser-finish.py'),palette]);raise SystemExit(r.returncode)
