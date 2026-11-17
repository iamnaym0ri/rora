# Inside the API container (2.2.19j J2): WebP stills at up to 8192 x 6144. One process at a time, lowest CPU priority,
# stopping if the container already uses over 3 GB. (1) today's live decoder, read in place; (2) the release's decoder,
# twice per file; (3) calibration without the 8 s limit. Removes everything it brought.
B=/tmp/rora-2219j-bench
cd $B || exit 1
ln -sfn /app/backend-logic/node_modules node_modules; ln -sfn /app/backend-logic/node_modules worker-new/node_modules
guard() { cur=$(cat /sys/fs/cgroup/memory.current 2>/dev/null || echo 0); if [ "$cur" -gt 3000000000 ]; then echo "{\"stopped\":\"memory\",\"current\":$cur}"; return 1; fi; return 0; }
echo "{\"start\":\"$(date -u +%FT%TZ)\",\"memoryCurrent\":\"$(cat /sys/fs/cgroup/memory.current)\",\"loadavg\":\"$(cut -d' ' -f1-3 /proc/loadavg)\",\"cpus\":\"$(nproc)\"}"
for f in files/still-8192x6144-q50.webp files/lossy-photo-8192x6144-q75.webp; do guard || break; nice -n 19 node run.mjs /app/backend-logic/shared 1 "$f" | sed 's/^{/{"worker":"today",/'; done
for f in files/*.webp; do guard || break; nice -n 19 node run.mjs worker-new 2 "$f" | sed 's/^{/{"worker":"new",/'; done
for f in files-msg/*.webp; do guard || break; PROFILE=message nice -n 19 node run.mjs worker-new 2 "$f" | sed 's/^{/{"worker":"new",/'; done
for f in files/lossless-* files-msg/lossless-*; do guard || break; nice -n 19 node opt-one.mjs "$f" '{"lossless":true,"effort":3}'; done
for f in files/lossless-poster-8192x6144.webp files-msg/lossless-photo-4900x4900.webp; do guard || break; nice -n 19 node opt-one.mjs "$f" '{"lossless":true,"effort":0}'; done
for e in 1 2 3 4; do guard || break; nice -n 19 node opt-one.mjs files/lossy-photo-8192x6144-q75.webp "{\"quality\":92,\"alphaQuality\":100,\"effort\":$e}"; done
echo "{\"end\":\"$(date -u +%FT%TZ)\",\"memoryPeak\":\"$(cat /sys/fs/cgroup/memory.peak 2>/dev/null)\",\"memoryCurrentAfter\":\"$(cat /sys/fs/cgroup/memory.current 2>/dev/null)\",\"loadavg\":\"$(cut -d' ' -f1-3 /proc/loadavg)\"}"
cd / && rm -rf $B && echo '{"removed":true}'
