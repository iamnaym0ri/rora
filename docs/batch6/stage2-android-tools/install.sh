#!/usr/bin/env bash
# Stage 2 in-place install on the A16 (R5GL54K932P). Never uninstalls, clears data, logs out, switches accounts or touches the network.
# Usage: install.sh <apk> <tag>     (RORA_PHONE_HOLDER must hold the phone lock; EV = evidence folder)
# Preservation is compared with the PRE-INSTALL snapshot of whatever account is signed in now (since 25 Oct the
# owner's own account 28 is on the A16; never assume a historical account or draft count).
set -euo pipefail
APK="$1"; TAG="$2"
HERE="$(cd "$(dirname "$0")" && pwd)"
P=C:/Users/Joshua/rora-device-tools/android/phone.mjs
ADB=C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe
S=R5GL54K932P
export RORA_PHONE_HOLDER="${RORA_PHONE_HOLDER:-android runner VERSE-B6S2}"
EV="${EV:-C:/rw/verse-s2-out/evidence}"; mkdir -p "$EV"
node "$P" status | node -e "const s=JSON.parse(require('fs').readFileSync(0,'utf8')); if(!s.screen.awake||s.screen.keyguard) {console.error('REFUSE: phone asleep or locked'); process.exit(2)} if(!s.lock||s.lock.holder!==process.env.RORA_PHONE_HOLDER){console.error('REFUSE: lock not held by '+process.env.RORA_PHONE_HOLDER); process.exit(2)} if(s.forwards){console.error('REFUSE: forward present'); process.exit(2)} console.log('ready', s.rora.pid, s.screen.focus)"
PRE="$EV/pre-$TAG.json"; POST="$EV/post-$TAG.json"
node "$HERE/preserve.mjs" "$PRE" >/dev/null 2>&1 || { echo "REFUSE: pre-install preservation read failed (bring Rora to the front first)"; exit 2; }
"$ADB" -s $S install -r "$APK"
node "$P" launch --as "$RORA_PHONE_HOLDER" >/dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 2; node "$HERE/preserve.mjs" "$POST" >/dev/null 2>&1 && break; done
AP=$("$ADB" -s $S shell pm path com.rorasocial.app | head -1 | sed 's/package://' | tr -d '\r')
echo "installed $("$ADB" -s $S shell sha256sum "$AP" | cut -c1-64)"
node -e "
const fs=require('fs'); const pre=JSON.parse(fs.readFileSync('$PRE')); const a=JSON.parse(fs.readFileSync('$POST'));
const sum=x=>({acct:x.accountIds.join(','),drafts:x.rows.filter(r=>r.type==='draft').length,actions:x.rows.filter(r=>r.type==='action').length,journal:x.journalHash.slice(0,12),cookies:x.cookieValuesHash.slice(0,12),route:x.route});
console.log('pre ', JSON.stringify(sum(pre))); console.log('post', JSON.stringify(sum(a)));
const ok=pre.accountIds.every(id=>a.accountIds.includes(id)) && a.journalHash===pre.journalHash;
console.log(ok?'PRESERVED: same account signed in, journal exact':'CHECK: preservation differs from the pre-install snapshot');"
