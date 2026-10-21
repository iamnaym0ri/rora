from walk import *
tap('daylight-close-state-recovered',"[...document.querySelectorAll('button')].find(e=>e.textContent==='Close state samples')")
tap('daylight-moderation-clean-enter',section('moderation'))
capture('iphone-daylight-100-moderation-clean')
tap('daylight-moderation-clean-back',label('Back to Verse menu'))
import runpy
sys.argv=['colors.py','daylight','--menu','--large'];runpy.run_path(str(E/'colors.py'),run_name='__main__')
