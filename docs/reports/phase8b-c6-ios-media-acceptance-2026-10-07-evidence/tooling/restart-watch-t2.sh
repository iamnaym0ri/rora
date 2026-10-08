#!/bin/zsh
# Ends Rora (by PID) the moment a POST /messages/send is in flight in the page after START, then relaunches it. Up to ~2 h.
SP=/private/tmp/claude-502/-Users-josh/30ca4f00-a0b7-44ad-91aa-03a33970b032/scratchpad
DEV=2DC98319-C439-5E32-8993-AB992FE43FB9
START=$(date -u +%Y-%m-%dT%H:%M:%S)
xcrun devicectl device info processes --device $DEV --json-output $SP/procs-w.json >/dev/null 2>&1
PID=$(python3 -c "import json; d=json.load(open('$SP/procs-w.json'))['result']['runningProcesses']; print([p['processIdentifier'] for p in d if '42E164D3' in p.get('executable','') and p.get('executable','').endswith('App.app/App')][0])")
echo "watch start $START pid $PID"
for i in $(seq 1 4000); do
  OUT=$(WI_WAIT=6 ~/.cache/rora-ios-tooling/venv/bin/python ~/.cache/rora-ios-tooling/wi.py "const W = window.__win; if (!W) return 'unarmed'; const s = W.sendStarts.filter(t => t > '$START'); return (s.length && W.inflight > 0) ? {inflightSince: s[s.length-1], inflight: W.inflight} : null;" 2>/dev/null | grep -v -iE "NotOpenSSLWarning|warnings.warn")
  if [[ "$OUT" == *inflightSince* ]]; then
    echo "upload in flight seen at $(date -u +%Y-%m-%dT%H:%M:%S): $OUT"
    xcrun devicectl device process terminate --device $DEV --pid $PID 2>&1 | tail -1; echo "terminated at $(date -u +%H:%M:%S)"
    xcrun devicectl device process launch --device $DEV com.rorasocial.app 2>&1 | tail -1; echo "relaunched at $(date -u +%H:%M:%S)"
    exit 0
  fi
  [[ "$OUT" == *unarmed* ]] && { echo "recorder not armed at $(date -u +%H:%M:%S)"; exit 2; }
done
echo "no upload seen"
