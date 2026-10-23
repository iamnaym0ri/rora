"""Same installed rora-iphone helper/lock, using the existing WDA LAN endpoint.
No device network setting is changed. The endpoint is supplied from the fresh runner log.
"""
import runpy, sys
helper=runpy.run_path('/Users/josh/.local/share/rora-ios-device/bin/iphone')
main=helper['main']
main.__globals__['WDA']=sys.argv.pop(1)
main()
