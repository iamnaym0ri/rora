#!/bin/sh
# Round 3: native notification suites against the LOCAL fixture. The fixture server lives only inside this script
# (started here, stopped at the end whatever happens); adb reverse tcp:8787 is set for the run and removed after.
# Usage: run-suites.sh <label> <suite.mjs>...
S="C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/88605867-a2ad-4aee-9a0d-2a562c65bb2f/scratchpad/r3"
A="C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe"
export PATH="/c/Users/Joshua/AppData/Local/Programs/rora-toolchain/node-v24.11.1-win-x64:$PATH"
cd "$S" || exit 1
LABEL="$1"; shift
node notification-fixture-server.mjs > "private/fixture-$LABEL.log" 2>&1 &
FX=$!
cleanup() { kill $FX 2>/dev/null; "$A" reverse --remove tcp:8787 >/dev/null 2>&1; "$A" forward --remove tcp:9222 >/dev/null 2>&1; sleep 1; }
trap cleanup EXIT
for i in $(seq 1 30); do curl -s -m 1 http://127.0.0.1:8787/__log >/dev/null && break; sleep 0.5; done
"$A" reverse tcp:8787 tcp:8787 >/dev/null
attach() {
  for i in $(seq 1 30); do
    pid=$("$A" shell pidof com.rorasocial.app | tr -d '\r' | cut -d' ' -f1)
    if [ -n "$pid" ]; then "$A" forward tcp:9222 localabstract:webview_devtools_remote_$pid >/dev/null && curl -s -m 2 http://127.0.0.1:9222/json | grep -q localhost && return 0; fi
    "$A" shell monkey -p com.rorasocial.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 2
  done; return 1
}
for t in "$@"; do
  name=$(basename "$t" .mjs)
  attach || { echo "$name: DevTools not reachable"; continue; }
  timeout 480 node "$t" > "private/$LABEL-$name.json" 2> "private/$LABEL-$name.err"
  echo "$name: exit $? ($(wc -c < "private/$LABEL-$name.json") bytes)"
  sleep 2
done
echo "fixture requests in the last suite: $(curl -s -m 2 http://127.0.0.1:8787/__log | grep -o '"path"' | wc -l)"
