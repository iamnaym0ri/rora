from phone import *
import runpy
native=runpy.run_path(I)
def zoom_state(name):
 v=read("const s=document.querySelector('.sw-fullview-stage'),i=s?.querySelector('img');return {route:location.pathname,zoomed:s?.dataset.zoomed,transform:i?.style.transform,viewportScale:visualViewport.scale,outer:scrollY};")
 log({'nativeZoomResult':name,'value':v});print(name,v,flush=True);capture(name)
def pinch():
 p=tap(selector('.sw-fullview-stage'),False);x=p['x'];y=p['y']
 actions=[]
 for n,sign in enumerate([-1,1]):
  actions.append({'type':'pointer','id':f'finger{n+1}','parameters':{'pointerType':'touch'},'actions':[{'type':'pointerMove','duration':0,'x':int(x+sign*40),'y':int(y)},{'type':'pointerDown','button':0},{'type':'pause','duration':80},{'type':'pointerMove','duration':650,'x':int(x+sign*140),'y':int(y)},{'type':'pointerUp','button':0}]})
 log({'nativePinch':native['req']('POST',f"/session/{native['session']()}/actions",{'actions':actions})});time.sleep(.4)
def double_tap():
 p=tap(selector('.sw-fullview-stage'),False)
 acts=[{'type':'pointerMove','duration':0,'x':int(p['x']),'y':int(p['y'])},{'type':'pointerDown','button':0},{'type':'pause','duration':60},{'type':'pointerUp','button':0},{'type':'pause','duration':80},{'type':'pointerDown','button':0},{'type':'pause','duration':60},{'type':'pointerUp','button':0}]
 log({'nativeDoubleTap':native['req']('POST',f"/session/{native['session']()}/actions",{'actions':[{'type':'pointer','id':'finger1','parameters':{'pointerType':'touch'},'actions':acts}]})});time.sleep(.4)
pinch();zoom_state('showcase-full-pinch');swipe_area(selector('.sw-fullview-stage'),'left');zoom_state('showcase-full-pan');double_tap();zoom_state('showcase-full-reset');double_tap();zoom_state('showcase-full-double');tap(label('Close full screen'));capture('showcase-full-focus-return')
