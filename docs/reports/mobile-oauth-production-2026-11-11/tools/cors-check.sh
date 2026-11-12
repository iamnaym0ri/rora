#!/bin/sh
# CORS preflight answers from the live API for a fixed set of origins (allowed ones and ones that must stay refused).
for o in https://rorasocial.com https://www.rorasocial.com https://app.rorasocial.com capacitor://localhost https://localhost http://localhost:5173 http://localhost https://evil.example.com ionic://localhost null; do
  acao=$(curl -s -o /dev/null -m 20 -A "rora-release-read/1.0" -X OPTIONS -H "Origin: $o" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type,x-csrf-token" -D - https://api.rorasocial.com/rora/main/mobile-trial/attempt | tr -d '\r' | grep -i '^access-control-allow-origin:' | cut -d' ' -f2-)
  echo "$o -> ${acao:-<none>}"
done
