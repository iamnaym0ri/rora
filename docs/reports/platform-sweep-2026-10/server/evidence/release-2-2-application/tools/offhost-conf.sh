#!/usr/bin/env bash
# PLATFORM-SWEEP release 2.2 §3.7 step 2.2 (036): write /etc/rora-recovery/rclone.conf on the data host (root, mode 600)
# from the owner's grant inputs in rora-Server's backend-logic .env (ACCESS_KEY_ID, SECRET_ACCESS_KEY, S3_ENDPOINT; the
# owner placed the new bucket-scoped R2 token there on 1 Nov). The values go from the file into node and over SSH stdin
# only: never argv, never a terminal, never a log. Prints names, lengths and booleans only.
# Exactly the proposal's remote: [offhost] type s3, provider Cloudflare, the two credentials, endpoint, no_check_bucket.
set -euo pipefail
DH=(ssh -o BatchMode=yes -o ConnectTimeout=15 -o IdentitiesOnly=yes -i "$HOME/.ssh/rora_vps_migration" ubuntu@100.115.119.16)
node -e '
const t = require("fs").readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env", "utf8");
const get = (n) => { const m = t.match(new RegExp("^" + n + "=(.*)$", "m")); return m ? m[1].trim().replace(/^[\x27\x22]|[\x27\x22]$/g, "") : ""; };
const k = get("ACCESS_KEY_ID"), s = get("SECRET_ACCESS_KEY"), e = get("S3_ENDPOINT").replace(/\/$/, "");
const ok = /^[0-9a-f]{32}$/.test(k) && /^[0-9a-f]{64}$/.test(s) && /^https:\/\/[0-9a-f]{32}\.r2\.cloudflarestorage\.com$/.test(e);
process.stderr.write(JSON.stringify({ ACCESS_KEY_ID: k.length, SECRET_ACCESS_KEY: s.length, S3_ENDPOINT: e.length, shapesOk: ok }) + "\n");
if (!ok) process.exit(3);
process.stdout.write(["[offhost]", "type = s3", "provider = Cloudflare", "access_key_id = " + k, "secret_access_key = " + s, "endpoint = " + e, "no_check_bucket = true", ""].join("\n"));
' | "${DH[@]}" 'sudo -n sh -c "umask 077; cat > /etc/rora-recovery/rclone.conf.new && chown root:root /etc/rora-recovery/rclone.conf.new && chmod 600 /etc/rora-recovery/rclone.conf.new && mv -f /etc/rora-recovery/rclone.conf.new /etc/rora-recovery/rclone.conf" && sudo -n stat -c "%n mode=%a owner=%U:%G size=%s lines=" /etc/rora-recovery/rclone.conf | tr -d "\n" && sudo -n wc -l < /etc/rora-recovery/rclone.conf && echo "keys: $(sudo -n sed -n "s/^\([a-z_]*\) = .*/\1/p" /etc/rora-recovery/rclone.conf | tr "\n" " ")"'
