#!/usr/bin/env bash
# MAIN-B5 round 4 deploy verification (server, read-only), adapted from round 3's w1-checks.sh: R4 instead of R. §4 checks: read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
# link bumps that post's share-open counter). Round 2's w1-checks.sh plus the TikTok in-app Android UA, association files
# hashed as raw bytes (curl -o) and compared with R's committed files, and a verdict per check.
#   w1-checks.sh <label> [expected SPA entry, e.g. index-XXXX.js; omit before W1]
set -u
WT=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt
R3=55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3   # round 4: R4 (variable name kept from round 2b)
SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
TIKTOK='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0'
TIKTOK_A='Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4'
WHATSAPP='WhatsApp/2.23.20.0'
DISCORD='Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
WANT_ENTRY=${2:-}
FAILS=0
verdict() { if [ "$1" = 1 ]; then echo "  => PASS"; else echo "  => FAIL ($2)"; FAILS=$((FAILS+1)); fi; }
echo "### W1 §4 checks ($1) $(date -u +%FT%TZ)${WANT_ENTRY:+ expected entry=$WANT_ENTRY}"
echo "# UAs: TikTok in-app iPhone = $TIKTOK"
echo "#      TikTok in-app Android = $TIKTOK_A"
echo "#      WhatsApp = $WHATSAPP; Discordbot = $DISCORD"
echo "#      iPhone Safari = $SAFARI"
classify() { # body -> SPA entry=… | CARD og:title=… | OTHER
  local b=$1; local t; t=$(printf '%s' "$b" | grep -oE '<meta property="og:title" content="[^"]*"' | head -1 | sed 's/.*content=//')
  if printf '%s' "$b" | grep -q 'id="root"'; then echo "SPA entry=$(printf '%s' "$b" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)"
  elif [ -n "$t" ]; then echo "CARD og:title=$t twitter:card=$(printf '%s' "$b" | grep -c 'twitter:card')"
  else echo "OTHER"; fi; }
for h in rorasocial.com app.rorasocial.com; do
  echo "## $h"
  for p in /.well-known/apple-app-site-association /.well-known/assetlinks.json; do
    f=$(mktemp); hdr=$(curl -s -D - -o "$f" "https://$h$p" | tr -d '\r'); code=$(echo "$hdr" | head -1 | awk '{print $2}'); ct=$(echo "$hdr" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
    sha=$(sha256sum "$f" | cut -d' ' -f1); want=$(git -C "$WT" show "$R3:rora-frontend/public$p" | sha256sum | cut -d' ' -f1)
    extra=""; case $p in *apple*) extra="rora_web=$(grep -c 'rora_web' "$f")";; *assetlinks*) extra="fp_4B7CF56F=$(grep -c '4B:7C:F5:6F' "$f") fp_2883AC87=$(grep -c '28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56' "$f")";; esac
    echo "$p: HTTP $code content-type=$ct bytes=$(stat -c %s "$f") sha256=$sha R-file=$want $extra"; rm -f "$f"
    ok=0; [ "$code" = 200 ] && [ "${ct%%;*}" = application/json ] && [ "$sha" = "$want" ] && ok=1; verdict $ok "want 200 application/json (media type; assetlinks carries ; charset=utf-8 as in round 2), bytes equal to R's file"
  done
  for spec in "TikTok in-app iPhone|$TIKTOK|/s/profile/rora|SPA" "TikTok in-app Android|$TIKTOK_A|/s/profile/rora|SPA" \
              "WhatsApp|$WHATSAPP|/s/profile/rora|CARD" "Discordbot|$DISCORD|/s/profile/rora|CARD" \
              "iPhone Safari|$SAFARI|/s/profile/rora|SPA" "Discordbot|$DISCORD|/s/profile/rora?rora_web=1|SPA" "Discordbot|$DISCORD|/s/verse/303|VCARD"; do
    name=${spec%%|*}; rest=${spec#*|}; ua=${rest%%|*}; rest=${rest#*|}; p=${rest%%|*}; exp=${rest#*|}
    out=$(curl -s -A "$ua" -w '\n%{http_code} %{redirect_url}' "https://$h$p"); last=$(echo "$out" | tail -1); b=$(echo "$out" | sed '$d')
    code=${last% *}; c=$(classify "$b")
    echo "$name $p: HTTP $code redirect=${last#* } | $c"
    ok=0
    case $exp in
      SPA) if [ "$code" = 200 ]; then
             if [ -n "$WANT_ENTRY" ]; then [ "$c" = "SPA entry=/assets/$WANT_ENTRY" ] && ok=1
             else case $c in "SPA entry=/assets/index-"*) ok=1;; esac; fi
           fi
           verdict $ok "want 200 SPA${WANT_ENTRY:+ entry $WANT_ENTRY}";;
      CARD) [ "$code" = 200 ] && [ "$c" = 'CARD og:title="@rora · Rora" twitter:card=1' ] && ok=1; verdict $ok 'want 200 card og:title "@rora · Rora" with twitter:card';;
      VCARD)
        img=$(printf '%s' "$b" | grep -oE '<meta property="og:image" content="[^"]*"' | head -1 | sed 's/.*content="//; s/"$//; s/&amp;/\&/g')
        echo "  og:image=$img"
        ic=""; ict=""; isz=""
        if [ -n "$img" ]; then
          f=$(mktemp); ih=$(curl -s -D - -o "$f" -A "$DISCORD" "$img" | tr -d '\r'); ic=$(echo "$ih" | head -1 | awk '{print $2}'); ict=$(echo "$ih" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
          isz=$($NODE -e 'const b=require("fs").readFileSync(process.argv[1]);let i=2;while(i<b.length){if(b[i]!==0xFF){i++;continue}const m=b[i+1];if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC){console.log(b.readUInt16BE(i+7)+"x"+b.readUInt16BE(i+5));process.exit(0)}i+=2+b.readUInt16BE(i+2)}console.log("no-SOF")' "$f")
          echo "  image: HTTP $ic content-type=$ict cache-control=$(echo "$ih" | awk -F': ' 'tolower($1)=="cache-control"{print $2}') bytes=$(stat -c %s "$f") size=$isz sha256=$(sha256sum "$f" | cut -c1-16)…"
          rm -f "$f"
        fi
        [ "$code" = 200 ] && case $c in "CARD og:title="*) true;; *) false;; esac && [ "$c" != 'CARD og:title="@rora · Rora" twitter:card=1' ] && \
          case $img in https://api.rorasocial.com/api/share/preview/verse/303.jpg*) true;; *) false;; esac && [ "$ic" = 200 ] && [ "$ict" = image/jpeg ] && [ "$isz" = 1080x1080 ] && ok=1
        verdict $ok "want 200 Verse card whose og:image (verse/303) answers 200 image/jpeg 1080x1080";;
    esac
  done
done
echo "### checks failed: $FAILS"
exit $FAILS
