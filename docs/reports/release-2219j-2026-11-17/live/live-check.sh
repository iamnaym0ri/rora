# Inside the API container (2.2.19j live check): the DEPLOYED decoder read in place, and Verse creation's deployed
# picture check, on three WebP stills. No network, no providers. Removes everything it brought.
B=/tmp/rora-2219j-live
cd $B || exit 1
ln -sfn /app/backend-logic/node_modules node_modules
echo "{\"start\":\"$(date -u +%FT%TZ)\",\"memoryCurrent\":\"$(cat /sys/fs/cgroup/memory.current)\"}"
for f in files/*.webp; do nice -n 19 node run.mjs /app/backend-logic/shared 1 "$f" | sed 's/^{/{"worker":"deployed",/'; done
cd /app/backend-logic && LOG_LEVEL=silent nice -n 19 node /tmp/rora-2219j-live/live-check.mjs
cd / && rm -rf $B && echo '{"removed":true}'
