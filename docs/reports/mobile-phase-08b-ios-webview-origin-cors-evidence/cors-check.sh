#!/usr/bin/env bash
# Sanitized CORS probe: prints status + CORS headers; cookie values are never printed.
API=https://api.rorasocial.com
ORIGINS=(capacitor://app.rorasocial.com capacitor://localhost https://localhost https://rorasocial.com https://app.rorasocial.com https://join.rorasocial.com https://evil.example null capacitor://evil.example)
for o in "${ORIGINS[@]}"; do
  g=$(curl -sS -m 20 -o /dev/null -D - -H "Origin: $o" "$API/rora/main/csrf" | tr -d '\r')
  p=$(curl -sS -m 20 -o /dev/null -D - -X OPTIONS -H "Origin: $o" -H "Access-Control-Request-Method: POST" \
      -H "Access-Control-Request-Headers: content-type,x-csrf-token,x-request-id,x-requested-with,x-rora-client" "$API/rora/main/login" | tr -d '\r')
  gs=$(echo "$g" | head -1 | awk '{print $2}'); ps=$(echo "$p" | head -1 | awk '{print $2}')
  gao=$(echo "$g" | grep -i '^access-control-allow-origin:' | cut -d' ' -f2-); gac=$(echo "$g" | grep -i '^access-control-allow-credentials:' | cut -d' ' -f2-)
  gck=$(echo "$g" | grep -i '^set-cookie:' | sed -E 's/^[Ss]et-[Cc]ookie: ([^=]+)=[^;]*(.*)/\1=<redacted>\2/' | paste -sd'|')
  pao=$(echo "$p" | grep -i '^access-control-allow-origin:' | cut -d' ' -f2-); pac=$(echo "$p" | grep -i '^access-control-allow-credentials:' | cut -d' ' -f2-)
  pah=$(echo "$p" | grep -i '^access-control-allow-headers:' | cut -d' ' -f2-); pam=$(echo "$p" | grep -i '^access-control-allow-methods:' | cut -d' ' -f2-)
  printf '%-34s GET /csrf %s ACAO=%s ACAC=%s cookie=[%s]\n' "$o" "$gs" "${gao:--}" "${gac:--}" "${gck:--}"
  printf '%-34s OPTIONS /login %s ACAO=%s ACAC=%s methods=%s headers=%s\n' "" "$ps" "${pao:--}" "${pac:--}" "${pam:--}" "${pah:--}"
done
echo "--- media router (unauthenticated, nonexistent ticket; shows CORS applies on /media)"
for o in capacitor://app.rorasocial.com https://evil.example; do
  m=$(curl -sS -m 20 -o /dev/null -D - -H "Origin: $o" "$API/media/delivery-status/cors-probe-nonexistent" | tr -d '\r')
  printf '%-34s GET /media/delivery-status/<probe> %s ACAO=%s ACAC=%s\n' "$o" "$(echo "$m" | head -1 | awk '{print $2}')" \
    "$(echo "$m" | grep -i '^access-control-allow-origin:' | cut -d' ' -f2-)" "$(echo "$m" | grep -i '^access-control-allow-credentials:' | cut -d' ' -f2-)"
done
