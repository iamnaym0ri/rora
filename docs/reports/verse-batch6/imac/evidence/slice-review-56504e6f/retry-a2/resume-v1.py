from phone import *
tap(selector('button[data-section="top_mast"]'));tap(text('Edit'));capture('V1-daylight-200-top_mast');tap(selector('.dsx-prop[data-property="mastBackground"] .stc-hex input'));time.sleep(.6);capture('V1-daylight-200-keyboard');dismiss();capture('V1-daylight-200-dismissed');tap(label('Close Design Studio'));exit_verse();capture('V1-daylight-200-returned')
