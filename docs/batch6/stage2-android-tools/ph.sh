# Device helpers for Track A checks. Source me.
export RORA_PHONE_HOLDER="${RORA_PHONE_HOLDER:-android runner VERSE-B6S2}"
P=C:/Users/Joshua/rora-device-tools/android/phone.mjs
ADB=C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe
EV="${EV:-C:/rw/verse-s2-out/evidence}"
clean() { node $P status 2>/dev/null | grep -q '"forwards": null' || $ADB -s R5GL54K932P forward --remove tcp:9222 2>/dev/null; }
ev() { clean; node $P web eval "$1" 2>&1 | sed -n '/"value"/,$p' | tr -d '\n' | sed 's/  */ /g'; echo; clean; }
tapsel() { clean; node $P web tap "$1" 2>&1 | grep -E '"ok"|"error"' | tr -d '\n'; echo; clean; }
# tap a button by exact aria-label
tapl() { tapsel "[...document.querySelectorAll('button,a,[role=button]')].find(e=>e.getAttribute('aria-label')==='$1'&&e.getClientRects().length)"; }
# tap a button by exact trimmed text
tapt() { tapsel "[...document.querySelectorAll('button,a,[role=button]')].find(e=>e.textContent.trim()==='$1'&&e.getClientRects().length)"; }
shot() { clean; node $P shot "$EV/$1.png" 2>&1 | grep -q '"ok": true' && echo "shot $1"; clean; }
key() { clean; node $P key "$1" >/dev/null 2>&1; clean; }
swipe() { clean; node $P swipe "$@" >/dev/null 2>&1; clean; }
path() { ev "location.pathname+location.search"; }
# Enter a Verse from the Hub by its name (scrolls until its Enter button is visible).
enter() {
  local E="(()=>{const d=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Open details for $1'); let c=d; while(c&&!(c.querySelectorAll&&[...c.querySelectorAll('button')].some(x=>x.textContent.trim()==='Enter'))) c=c.parentElement; return c&&[...c.querySelectorAll('button')].find(x=>x.textContent.trim()==='Enter');})()"
  for i in 1 2 3 4 5; do
    clean
    local y=$(node $P web locate "$E" 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);console.log(j.element&&j.element.visible&&j.element.onTop&&j.element.y>500&&j.element.y<1900?'ok':(j.element?j.element.y:'none'))}catch{console.log('none')}})")
    clean
    [ "$y" = ok ] && break
    if [ "$y" != none ] && [ "$y" -lt 500 ] 2>/dev/null; then swipe 540 900 540 1500 --ms 350; else swipe 540 1600 540 900 --ms 350; fi
    sleep 1
  done
  tapsel "$E"
}
# Enter a Verse from the Hub by scrolling its Enter button to the middle first.
enter2() {
  local E="(()=>{const d=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Open details for $1'); let c=d; while(c&&!(c.querySelectorAll&&[...c.querySelectorAll('button')].some(x=>x.textContent.trim()==='Enter'))) c=c.parentElement; return c&&[...c.querySelectorAll('button')].find(x=>x.textContent.trim()==='Enter');})()"
  ev "($E).scrollIntoView({block:'center'}), true" >/dev/null; sleep 1; tapsel "$E"
}
