# Command Panel capture helpers (read-only: opens pages, scrolls, screenshots, reads text). Source after ph.sh.
CPEV="${CPEV:-C:/rw/verse-s2-out/evidence/cpinv}"
mkdir -p "$CPEV"
cpshot() { clean; node $P shot "$CPEV/$1.png" 2>&1 | grep -q '"ok": true' && echo "shot $1"; clean; }
# The element that scrolls the panel page.
CPSCROLL="(()=>{const p=document.querySelector('.v-command-panel');if(!p)return null;const all=[p,...p.querySelectorAll('*')].filter(e=>{const s=getComputedStyle(e);return /(auto|scroll)/.test(s.overflowY)&&e.scrollHeight>e.clientHeight+4&&e.clientHeight>200});return all.sort((a,b)=>b.clientHeight-a.clientHeight)[0]||null})()"
cprows() { ev "[...document.querySelectorAll('.v-command-panel-section-btn')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim()).join('|')"; }
# Dump a page: heading, text lines, monospace count, font sizes, small targets, scroll height.
cpdump() {
  local js="(()=>{const p=document.querySelector('.v-command-panel');if(!p)return 'no panel';const vis=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';const txt=p.innerText.split('\n').map(s=>s.trim()).filter(Boolean);const els=[...p.querySelectorAll('*')].filter(vis);const leaf=els.filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));const mono=leaf.filter(e=>/mono|courier|menlo|consolas/i.test(getComputedStyle(e).fontFamily));const sizes={};leaf.forEach(e=>{const k=getComputedStyle(e).fontSize;sizes[k]=(sizes[k]||0)+1});const small=[...p.querySelectorAll('button,a,input,select,textarea,[role=button]')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return {l:(e.getAttribute('aria-label')||e.textContent.trim()||e.placeholder||e.tagName).slice(0,40),w:Math.round(r.width),h:Math.round(r.height)}}).filter(o=>o.w<44||o.h<44);const sc=$CPSCROLL;const upper=leaf.filter(e=>getComputedStyle(e).textTransform==='uppercase').map(e=>e.textContent.trim().slice(0,30));return JSON.stringify({lines:txt.length,text:txt,monoCount:mono.length,monoSample:mono.slice(0,25).map(e=>e.textContent.trim().slice(0,50)),uppercase:upper.slice(0,40),fontSizes:sizes,smallTargets:small,scrollHeight:sc?sc.scrollHeight:null,clientHeight:sc?sc.clientHeight:null})})()"
  clean; node $P web eval "$js" 2>&1 | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);const v=j.value||j.result||j;require('fs').writeFileSync(process.argv[1],typeof v==='string'?v:JSON.stringify(v));const o=JSON.parse(typeof v==='string'?v:JSON.stringify(v));console.log('dump',process.argv[1].split('/').pop(),'lines',o.lines,'mono',o.monoCount,'scroll',o.scrollHeight,'/',o.clientHeight,'small',o.smallTargets&&o.smallTargets.length)}catch(e){console.log('dump failed',e.message,s.slice(0,200))}})" "$CPEV/$1.json"; clean
}
# Screenshot a page top to bottom (up to 8 screens).
cpscroll() {
  local name=$1 i=0
  ev "(()=>{const s=$CPSCROLL;if(s)s.scrollTop=0;return !!s})()" >/dev/null; sleep 0.6
  cpshot "$name-0"
  while [ $i -lt 7 ]; do
    i=$((i+1))
    local more=$(ev "(()=>{const s=$CPSCROLL;if(!s)return 'none';if(s.scrollTop+s.clientHeight>=s.scrollHeight-4)return 'end';s.scrollTop+=s.clientHeight-80;return 'more'})()" | grep -o -E 'none|end|more')
    [ "$more" = more ] || break
    sleep 0.7; cpshot "$name-$i"
  done
}
cpopen() { tapl "Open Verse menu"; sleep 2.5; ev "!!document.querySelector('.v-command-panel')"; }
cpclose() { tapl "Close Command Panel"; sleep 1.5; }
cpback() { tapl "Back to Command Panel"; sleep 1.5; }
# Open the row named $2 on the index, dump and screenshot it, come back. $1 = prefix.
cppage() {
  local pre=$1 row=$2 slug=$(echo "$2" | tr 'A-Z' 'a-z' | sed 's/[^a-z0-9]\+/-/g;s/^-//;s/-$//')
  tapsel "[...document.querySelectorAll('.v-command-panel-section-btn')].find(b=>b.textContent.trim()==='$row'&&b.getClientRects().length)" >/dev/null
  sleep 3
  cpdump "$pre-$slug"
  cpscroll "$pre-$slug"
  cpback
}
# Capture the index and every row of the open Verse's panel. $1 = prefix.
cpall() {
  local pre=$1
  cpopen >/dev/null
  cpdump "$pre-index"; cpshot "$pre-index"
  local rows=$(cprows | sed -n 's/.*"value": "\(.*\)"}.*/\1/p')
  IFS='|' read -ra R <<< "$rows"
  for r in "${R[@]}"; do
    [ "$r" = "Exit Verse" ] && continue
    ev "(()=>{const b=[...document.querySelectorAll('.v-command-panel-section-btn')].find(b=>b.textContent.trim()==='$r');b&&b.scrollIntoView({block:'center'});return !!b})()" >/dev/null; sleep 0.8
    cppage "$pre" "$r"
  done
  cpclose
}
# Leave the Verse through the panel's Exit Verse and get back to the Hub's Joined tab.
cpexit() {
  cpopen >/dev/null; tapsel "document.querySelector('.v-command-panel-index-exit')" >/dev/null; sleep 4
  local p=$(path | grep -o '"/[^"]*"')
  case "$p" in *preview*) tapsel "[...document.querySelectorAll('button')].find(b=>/^Back to /.test(b.getAttribute('aria-label')||'')&&b.getClientRects().length)" >/dev/null; sleep 3;; esac
  case "$(path)" in *"/main/verses"*) ;; *) tapl "Verse Hub" >/dev/null; sleep 3;; esac
  tapt Joined >/dev/null; sleep 2; path
}
# Enter a Verse, capture its whole panel, leave.
cpverse() { enter2 "$1" >/dev/null; sleep 6; path; cpall "$2" 2>&1 | grep -v '"ok"'; cpexit; }
# Enter an owned Verse from the Hub's Owned tab: Preview, then Enter.
ownedEnter() {
  local E="(()=>{const d=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Open details for $1'); let c=d; while(c&&!(c.querySelectorAll&&[...c.querySelectorAll('button')].some(x=>x.textContent.trim()==='Preview'))) c=c.parentElement; return c&&[...c.querySelectorAll('button')].find(x=>x.textContent.trim()==='Preview');})()"
  ev "($E).scrollIntoView({block:'center'}), true" >/dev/null; sleep 1; tapsel "$E" >/dev/null; sleep 4
  tapt Enter >/dev/null; sleep 6; path
}
# Leave the Verse through Exit Verse and get back to the Owned tab.
ownedExit() {
  cpopen >/dev/null; tapsel "document.querySelector('.v-command-panel-index-exit')" >/dev/null; sleep 4
  case "$(path)" in *preview*) tapsel "[...document.querySelectorAll('button')].find(b=>/^Back to /.test(b.getAttribute('aria-label')||'')&&b.getClientRects().length)" >/dev/null; sleep 3;; esac
  case "$(path)" in *"/main/verses"*) ;; *) tapl "Verse Hub" >/dev/null; sleep 3;; esac
  tapt Owned >/dev/null; sleep 2; path
}
ownedVerse() { ownedEnter "$1"; cpall "$2" 2>&1 | grep -v '"ok"'; ownedExit; }
# Search the open panel's index; prints result rows (command id: label).
cpsearch() {
  tapsel "document.querySelector('.v-command-panel input')" >/dev/null; sleep 1
  node $P text "$1" --as "$RORA_PHONE_HOLDER" >/dev/null 2>&1; sleep 1.5; key BACK; sleep 1
  ev "[...document.querySelectorAll('.v-command-panel [data-command-id]')].filter(e=>e.getClientRects().length).map(e=>e.getAttribute('data-command-id')+' :: '+e.textContent.trim().replace(/\s+/g,' ').slice(0,70)).join(' || ')"
}
cprun() { tapsel "document.querySelector('.v-command-panel [data-command-id=\"$1\"]')" >/dev/null; sleep 3; }
cppagetext() { ev "(()=>{const p=document.querySelector('.v-command-panel');return p?p.innerText.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,${1:-30}).join(' | '):'NO PANEL @ '+location.pathname+location.search})()"; }
# Exit through the panel with the Exit row scrolled into view first (owner indexes are taller than the screen).
cpExitRow() {
  ev "(()=>{const e=document.querySelector('.v-command-panel-index-exit');if(!e)return 'none';e.scrollIntoView({block:'center'});return 'ok'})()" >/dev/null; sleep 0.8
  tapsel "document.querySelector('.v-command-panel-index-exit')" >/dev/null; sleep 4
}
ownedExit() {
  ev "document.querySelector('.v-command-panel')?1:0" | grep -q '"value": 1' || { cpopen >/dev/null; }
  ev "!!document.querySelector('.v-command-panel-index-exit')" | grep -q true || { cpback; }
  cpExitRow
  case "$(path)" in *preview*) tapsel "[...document.querySelectorAll('button')].find(b=>/^Back to /.test(b.getAttribute('aria-label')||'')&&b.getClientRects().length)" >/dev/null; sleep 3;; esac
  case "$(path)" in *"/main/verses"*) ;; *) tapl "Verse Hub" >/dev/null; sleep 3;; esac
  tapt Owned >/dev/null; sleep 2; path
}
# Enter only if the Hub has the card; refuse otherwise so a failed exit can't mislabel captures.
ownedVerse() {
  case "$(path)" in *"/main/verses"*) ;; *) echo "NOT ON HUB, refusing $2"; return 1;; esac
  ownedEnter "$1"
  case "$(path)" in *"/verse/"*) ;; *) echo "DID NOT ENTER $1"; return 1;; esac
  cpall "$2" 2>&1 | grep -v '"ok"'; ownedExit
}
ownedExit() {
  ev "document.querySelector('.v-command-panel')?1:0" | grep -q '"value": 1' || { cpopen >/dev/null; }
  ev "(()=>{const b=document.querySelector('[aria-label=\"Back to Command Panel\"]');return !!(b&&b.getClientRects().length)})()" | grep -q true && cpback
  cpExitRow
  case "$(path)" in *preview*) tapsel "[...document.querySelectorAll('button')].find(b=>/^Back to /.test(b.getAttribute('aria-label')||'')&&b.getClientRects().length)" >/dev/null; sleep 3;; esac
  case "$(path)" in *"/main/verses"*) ;; *) tapl "Verse Hub" >/dev/null; sleep 3;; esac
  tapt Owned >/dev/null; sleep 2; path
}
# Capture only the named rows ("A|B|C") of the open Verse's panel.
cpsome() {
  local pre=$1; IFS='|' read -ra R <<< "$2"
  cpopen >/dev/null; cpdump "$pre-index"; cpshot "$pre-index"
  for r in "${R[@]}"; do
    ev "(()=>{const b=[...document.querySelectorAll('.v-command-panel-section-btn')].find(b=>b.textContent.trim()==='$r');b&&b.scrollIntoView({block:'center'});return !!b})()" | grep -q true || { echo "no row $r"; continue; }
    sleep 0.8; cppage "$pre" "$r"; key BACK >/dev/null 2>&1; sleep 0.5
    ev "(()=>{const b=document.querySelector('[aria-label=\"Back to Command Panel\"]');return !!(b&&b.getClientRects().length)})()" | grep -q true && cpback
  done
}
ownedSome() {
  case "$(path)" in *"/main/verses"*) ;; *) echo "NOT ON HUB, refusing $2"; return 1;; esac
  ownedEnter "$1"
  case "$(path)" in *"/verse/"*) ;; *) echo "DID NOT ENTER $1"; return 1;; esac
  cpsome "$2" "$3" 2>&1 | grep -v '"ok"'; ownedExit
}
