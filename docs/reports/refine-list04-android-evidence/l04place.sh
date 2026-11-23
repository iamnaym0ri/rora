#!/usr/bin/env bash
# Bring a chat message on screen with real swipes (Rora in front checked before each), then print its rect.
# usage: bash l04place.sh <messageId>
ADB=C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe
PH="bash C:/Users/Joshua/rora-coordinator/refine/tools/ph.sh"
id="$1"
front() { $ADB -s R5GL54K932P shell dumpsys window | grep mCurrentFocus | grep -q com.rorasocial.app; }
for i in $(seq 1 40); do
  top=$($PH web eval "(() => { const n = document.querySelector('.main-chat-body [data-message-id=\"$id\"]'); if (!n) return 'none'; const r = n.getBoundingClientRect(); return String(Math.round(r.top)) + ' ' + String(Math.round(r.height)); })()" 2>/dev/null | grep '"value"' | sed 's/.*"value": "\(.*\)".*/\1/')
  set -- $top
  t=$1; h=$2
  [ "$t" = "none" ] && { echo "no row $id"; exit 1; }
  # on screen: its top between 110 and 700 - height/2
  if [ "$t" -ge 110 ] && [ "$t" -le 420 ]; then echo "PLACED $id top=$t h=$h"; exit 0; fi
  front || { echo "NOT FRONT"; exit 2; }
  if [ "$t" -lt -3000 ]; then $ADB -s R5GL54K932P shell input swipe 540 500 540 2000 120;    # fling up through older rows
  elif [ "$t" -lt 110 ]; then d=$(( (200 - t) * 28 / 10 )); [ $d -gt 1300 ] && d=1300; $ADB -s R5GL54K932P shell input swipe 540 600 540 $((600 + d)) 800;
  else d=$(( (t - 200) * 28 / 10 )); [ $d -gt 1300 ] && d=1300; $ADB -s R5GL54K932P shell input swipe 540 1900 540 $((1900 - d)) 800; fi
  sleep 1.5
done
echo "gave up $id top=$t"; exit 3
