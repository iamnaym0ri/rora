# Inside the API container (2.2.19j J2, final): the release's exact decoder on every WebP still, twice each, then the
# repeated-tile calibration without the 8 s limit. One at a time, lowest priority, 3 GB guard. Removes everything.
B=/tmp/rora-2219j-final
cd $B || exit 1
ln -sfn /app/backend-logic/node_modules node_modules; ln -sfn /app/backend-logic/node_modules worker-final/node_modules
guard() { cur=$(cat /sys/fs/cgroup/memory.current 2>/dev/null || echo 0); if [ "$cur" -gt 3000000000 ]; then echo "{\"stopped\":\"memory\",\"current\":$cur}"; return 1; fi; return 0; }
echo "{\"start\":\"$(date -u +%FT%TZ)\",\"memoryCurrent\":\"$(cat /sys/fs/cgroup/memory.current)\",\"loadavg\":\"$(cut -d' ' -f1-3 /proc/loadavg)\"}"
for f in files/*.webp; do guard || break; nice -n 19 node run.mjs worker-final 2 "$f" | sed 's/^{/{"worker":"final",/'; done
for f in files-msg/*.webp; do guard || break; PROFILE=message nice -n 19 node run.mjs worker-final 2 "$f" | sed 's/^{/{"worker":"final",/'; done
for f in files/lossless-tile16-8192x6144.webp files/lossless-tile512-8192x6144.webp; do guard || break; nice -n 19 node opt-one.mjs "$f" '{"lossless":true,"effort":3}'; done
echo "{\"end\":\"$(date -u +%FT%TZ)\",\"memoryPeak\":\"$(cat /sys/fs/cgroup/memory.peak 2>/dev/null)\",\"memoryCurrentAfter\":\"$(cat /sys/fs/cgroup/memory.current 2>/dev/null)\",\"loadavg\":\"$(cut -d' ' -f1-3 /proc/loadavg)\"}"
cd / && rm -rf $B && echo '{"removed":true}'
