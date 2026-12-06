#!/usr/bin/env bash
# Rora data host: the on-host steps of installer v2 (#2968). Run as root, by infra/datahost/rora-datahost,
# from the kit it copies to /opt/rora-install. Output is one JSON line per step: names, counts, states.
# It never prints a secret: the owner's files under /root/rora-secrets are checked by mode, never read aloud.
set -euo pipefail

KIT=/opt/rora-install
DH=$KIT/datahost
SECRETS=/root/rora-secrets
OPERATOR=${RORA_OPERATOR:-ubuntu}
ROLE_FILE=/etc/rora/datahost-role
PY="python3 $DH/host/rora_restore.py"

die() { printf '{"step":"%s","ok":false,"code":"%s"}\n' "$1" "$2"; exit 1; }
ok() { printf '{"step":"%s","ok":true%s}\n' "$1" "${2:+,$2}"; }
[ "$(id -u)" -eq 0 ] || die host run_as_root
secret_ok() { [ -f "$1" ] && [ "$(stat -c '%a %u' "$1")" = "600 0" ]; }
ts_json() { tailscale status --json 2>/dev/null || echo '{}'; }
ts_self() { ts_json | python3 -c 'import json,sys; s=json.load(sys.stdin).get("Self") or {}; print(json.dumps({"name":(s.get("DNSName") or "").rstrip("."),"ips":s.get("TailscaleIPs"),"tags":s.get("Tags") or []}))'; }
is_production() { ts_json | python3 -c 'import json,sys; s=json.load(sys.stdin).get("Self") or {}; sys.exit(0 if "tag:rora-data-host" in (s.get("Tags") or []) else 1)'; }  # this node's own tags only, never a peer's
role() { cat "$ROLE_FILE" 2>/dev/null || echo none; }
set_role() { install -d -m 0755 /etc/rora; echo "$1" > "$ROLE_FILE"; }
compose_dir() { (cd /opt/rora-data/supabase && sudo -u "$OPERATOR" docker compose "$@"); }
dns_dir() { (cd /opt/rora-data/private-dns && RORA_DNS_BIND_IP=$(tailscale ip -4 | head -1) sudo -E -u "$OPERATOR" docker compose "$@"); }

step=${1:-}; shift || true
case "$step" in
operator)
  # First contact as root, on an image with no usable sudo user (Contabo: root with a password; its `ubuntu` is
  # locked and has no key). The operator logs in with the keys root has (the installer key the owner placed),
  # has no password at all, and uses sudo without one. Any provider: run once, as root, before everything else.
  op=${1:-}
  [[ "$op" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] && [ "$op" != root ] || die operator operator_name_invalid
  [ -s /root/.ssh/authorized_keys ] || die operator root_has_no_authorized_keys
  id -u "$op" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$op" >/dev/null
  passwd -l "$op" >/dev/null 2>&1 || true
  [ "$(passwd -S "$op" | awk '{print $2}')" = L ] || die operator operator_password_not_locked
  usermod -aG sudo "$op"
  home=$(getent passwd "$op" | cut -d: -f6)
  install -d -m 0700 -o "$op" -g "$op" "$home/.ssh"
  touch "$home/.ssh/authorized_keys"
  cat "$home/.ssh/authorized_keys" /root/.ssh/authorized_keys | awk 'NF && !seen[$0]++' > "$home/.ssh/authorized_keys.new"
  install -m 0600 -o "$op" -g "$op" "$home/.ssh/authorized_keys.new" "$home/.ssh/authorized_keys"; rm -f "$home/.ssh/authorized_keys.new"
  printf '%s ALL=(ALL) NOPASSWD:ALL\n' "$op" > /etc/sudoers.d/.rora-operator.tmp   # a dotted name is ignored by sudo
  chmod 0440 /etc/sudoers.d/.rora-operator.tmp
  visudo -cqf /etc/sudoers.d/.rora-operator.tmp || { rm -f /etc/sudoers.d/.rora-operator.tmp; die operator sudoers_invalid; }
  mv /etc/sudoers.d/.rora-operator.tmp /etc/sudoers.d/90-rora-operator
  ok operator "\"user\":\"$op\",\"passwordLocked\":true,\"keys\":$(grep -c '^ssh-' "$home/.ssh/authorized_keys"),\"sudo\":\"nopasswd\""
  ;;

ssh-keys-only)
  # Keys only, and root does not log in over SSH (the operator uses sudo; the provider's console still works).
  # A drop-in that sorts first: sshd keeps the first value it reads, and a cloud image's own drop-in may turn
  # passwords ON (Contabo's 50-cloud-init.conf does), which an edit of sshd_config itself never overrides.
  install -d -m 0755 /etc/ssh/sshd_config.d /run/sshd
  printf '%s\n' '# Rora data host (installer v2): keys only; root does not log in over SSH.' \
    'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin no' > /etc/ssh/sshd_config.d/00-rora-keys-only.conf
  chmod 0644 /etc/ssh/sshd_config.d/00-rora-keys-only.conf
  sshd -t || die ssh-keys-only sshd_config_invalid
  systemctl reload ssh 2>/dev/null || systemctl reload sshd
  eff=$(sshd -T -C user=root,host=check,addr=192.0.2.1 | grep -E '^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin) ' | sort | tr '\n' ' ')
  [ "$eff" = "kbdinteractiveauthentication no passwordauthentication no permitrootlogin no " ] || die ssh-keys-only effective_config_not_keys_only
  ok ssh-keys-only "\"passwordAuthentication\":\"no\",\"kbdInteractiveAuthentication\":\"no\",\"permitRootLogin\":\"no\""
  ;;

reboot-if-required)
  # A pending kernel or libc (the image's own, or bootstrap's upgrade) is booted before the tailnet join and the
  # restore, so the data plane never starts on a kernel that is about to change.
  if [ -e /var/run/reboot-required ]; then
    pkgs=$(sort -u /var/run/reboot-required.pkgs 2>/dev/null | tr '\n' ' ' | tr -dc 'a-z0-9.+ -')
    systemd-run --quiet --on-active=5 --unit=rora-reboot systemctl reboot
    ok reboot-if-required "\"rebooting\":true,\"kernel\":\"$(uname -r)\",\"packages\":\"${pkgs% }\""
  else
    ok reboot-if-required "\"rebooting\":false,\"kernel\":\"$(uname -r)\""
  fi
  ;;

boot-check)
  newest=$(find /boot -maxdepth 1 -name 'vmlinuz-*' -printf '%f\n' | sed 's/^vmlinuz-//' | sort -V | tail -1)
  [ "$(uname -r)" = "$newest" ] || die boot-check running_kernel_is_not_the_newest_installed
  [ ! -e /var/run/reboot-required ] || die boot-check reboot_still_required
  systemctl is-active --quiet docker || die boot-check docker_not_active
  ok boot-check "\"kernel\":\"$(uname -r)\",\"swapMB\":$(free -m | awk '/Swap:/{print $2}'),\"held\":\"$(apt-mark showhold | sort | tr '\n' ' ' | sed 's/ $//')\""
  ;;

preflight)
  . /etc/os-release
  [ "$ID" = ubuntu ] && [[ "$VERSION" == *LTS* ]] || die preflight ubuntu_lts_required
  for f in tailnet-authkey recovery.key; do secret_ok "$SECRETS/$f" || die preflight "secret_${f//[.-]/_}_missing_or_not_root_0600"; done
  if command -v tailscale >/dev/null && is_production; then die preflight refusing_a_production_host; fi
  case "$(role)" in none|candidate) ;; *) die preflight "host_role_is_$(role)" ;; esac
  ok preflight "\"os\":\"$PRETTY_NAME\",\"kernel\":\"$(uname -r)\",\"cpus\":$(nproc),\"memMB\":$(free -m | awk '/Mem:/{print $2}'),\"diskGB\":$(df -BG --output=size / | tail -1 | tr -dc 0-9)"
  ;;

bootstrap)
  export DEBIAN_FRONTEND=noninteractive
  # A fresh image runs its own apt jobs at first boot: wait for the lock instead of failing on it.
  echo 'DPkg::Lock::Timeout "600";' > /etc/apt/apt.conf.d/90rora-lock-timeout
  apt-get update -qq && apt-get install -y -qq ca-certificates curl gnupg >/dev/null
  if ! command -v docker >/dev/null; then
    # Docker from docker.com, at the live host's version when the repository still offers it.
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
    chmod a+r /etc/apt/keyrings/docker.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -qq
    v=$(apt-cache madison docker-ce | awk '{print $3}' | grep -m1 '^5:29\.7\.2-' || true)
    cv=$(apt-cache madison docker-compose-plugin | awk '{print $3}' | grep -m1 '^5\.5\.0-' || true)
    apt-get install -y -qq "docker-ce${v:+=$v}" "docker-ce-cli${v:+=$v}" containerd.io docker-buildx-plugin "docker-compose-plugin${cv:+=$cv}" >/dev/null
  fi
  if ! command -v tailscale >/dev/null; then
    curl -fsSL https://tailscale.com/install.sh | sh >/dev/null
    tv=$(apt-cache madison tailscale | awk '{print $3}' | grep -m1 '^1\.104\.6$' || true)
    [ -n "$tv" ] && apt-get install -y -qq --allow-downgrades "tailscale=$tv" >/dev/null
  fi
  apt-mark hold docker-ce docker-ce-cli docker-compose-plugin tailscale >/dev/null
  # Updates, base tooling, keys-only sshd, Docker's IPv6 daemon.json (as live), UFW (public SSH open until the
  # tailnet path is proved; closed for good by close-public-ssh), unattended security updates.
  "$KIT/vps/bootstrap-host.sh" "$OPERATOR" >/var/log/rora-bootstrap.log 2>&1 || die bootstrap bootstrap_host_failed_see_var_log_rora_bootstrap_log
  apt-get install -y -qq rclone python3 >/dev/null
  if ! swapon --show=NAME --noheadings | grep -qx /swapfile; then
    fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  ok bootstrap "\"docker\":\"$(docker version --format '{{.Server.Version}}')\",\"compose\":\"$(docker compose version --short)\",\"tailscale\":\"$(tailscale version | head -1)\",\"rclone\":\"$(rclone version | head -1 | awk '{print $2}')\",\"swapMB\":$(free -m | awk '/Swap:/{print $2}')"
  ;;

join)
  secret_ok "$SECRETS/tailnet-authkey" || die join authkey_missing_or_not_root_0600
  if ! ts_json | grep -q '"BackendState": *"Running"'; then
    sed -i 's/\r//g' "$SECRETS/tailnet-authkey"   # Windows clipboard line ends; the key is never printed
    # A CANDIDATE: no Railway bridge may reach a half-restored node (the bridges' grants are to tag:rora-data-host).
    tailscale up --auth-key="file:$SECRETS/tailnet-authkey" --hostname=rora-data-candidate \
      --advertise-tags=tag:rora-data-candidate --ssh >/dev/null
  fi
  tailscale set --operator="$OPERATOR"
  [ "$(role)" = none ] && set_role candidate
  ok join "\"self\":$(ts_self),\"role\":\"$(role)\""
  ;;

host-files)
  # Recovery and uptime files the point does not carry (from the old host or the operator): checked, never shown.
  for f in /etc/rora-recovery/config.json /etc/rora-recovery/rclone.conf /etc/rora-recovery/recipient.crt; do
    secret_ok "$f" || die host-files "missing_or_not_root_0600_$(basename "$f" | tr '.-' '__')"
  done
  ip=$(tailscale ip -4 | head -1)
  python3 - "$ip" <<'PY'
import json, sys, pathlib
p = pathlib.Path('/etc/rora-recovery/config.json'); c = json.loads(p.read_text()); ip = sys.argv[1]
c['privateHost'] = ip; c['storageOrigin'] = 'http://%s:8000' % ip
p.write_text(json.dumps(c, indent=2) + '\n')
print(json.dumps({'step': 'host-files', 'ok': True, 'privateHost': ip, 'approved': c.get('approved'), 'keyRecoveryTested': c.get('keyRecoveryTested'),
                  'destinationMode': c.get('destinationMode'), 'offhost': bool(c.get('offhost')), 'uptimeSecrets': pathlib.Path('/etc/rora-uptime/alert.env').is_file()}))
PY
  ;;

timers-install)
  # Installed exactly as the repository says, and INERT: neither timer runs on a candidate.
  "$KIT/vps/install-recovery.sh" >/dev/null
  install -d -m 0700 /etc/rora-uptime && install -d -m 0755 /opt/rora-uptime
  install -m 0755 "$KIT/vps/uptime-check.py" /opt/rora-uptime/uptime-check.py
  install -m 0644 "$KIT/vps/rora-uptime.service" /etc/systemd/system/rora-uptime.service
  install -m 0644 "$KIT/vps/rora-uptime.timer" /etc/systemd/system/rora-uptime.timer
  python3 -m py_compile /opt/rora-uptime/uptime-check.py
  for u in rora-tailscale-address.service rora-data-plane.service; do
    sed "s/^User=ubuntu$/User=$OPERATOR/" "$DH/host/units/$u" > "/etc/systemd/system/$u"; chmod 0644 "/etc/systemd/system/$u"
  done
  systemctl daemon-reload
  systemctl enable rora-tailscale-address.service rora-data-plane.service >/dev/null 2>&1
  systemctl disable --now rora-recovery.timer rora-uptime.timer >/dev/null 2>&1 || true
  ok timers-install "\"recoveryTimer\":\"$(systemctl is-enabled rora-recovery.timer 2>/dev/null || true)\",\"uptimeTimer\":\"$(systemctl is-enabled rora-uptime.timer 2>/dev/null || true)\",\"dataPlane\":\"$(systemctl is-enabled rora-data-plane.service)\""
  ;;

images)
  n=0
  while read -r name image digest; do
    case "$name" in ''|\#*) continue ;; esac
    docker pull -q "${image%:*}@$digest" >/dev/null && docker tag "${image%:*}@$digest" "$image"
    n=$((n + 1))
  done < "$DH/stack/images.lock"
  ok images "\"pinned\":$n"
  ;;

restore)
  # fetch (newest off-site point, or the one named) -> decrypt -> census -> configure -> images -> database
  [ "$(role)" = candidate ] || die restore "host_role_is_$(role)"
  $PY fetch ${1:+--expect "$1"}
  $PY decrypt
  $PY census
  $PY configure "$(tailscale ip -4 | head -1)" --operator "$OPERATOR"
  "$0" images
  $PY restore-db
  ;;

verifiers)
  $PY verifiers
  ;;

stack-up)
  systemctl start rora-tailscale-address.service
  systemctl restart rora-data-plane.service
  deadline=$((SECONDS + 420))
  while :; do
    pending=$(docker ps --format '{{.Names}} {{.Status}}' | grep -cE '\((health: starting|unhealthy)\)' || true)
    [ "$pending" -eq 0 ] && [ "$(docker ps -q | wc -l)" -ge 12 ] && break
    [ $SECONDS -ge $deadline ] && die stack-up "containers_not_healthy_$(docker ps --format '{{.Names}}:{{.Status}}' | grep -E 'starting|unhealthy' | cut -d: -f1 | tr '\n' ',' | tr -dc 'a-z0-9,._-')"
    sleep 5
  done
  ok stack-up "\"containers\":$(docker ps -q | wc -l),\"healthy\":$(docker ps --format '{{.Status}}' | grep -c '(healthy)')"
  ;;

storage)  $PY restore-storage ;;
verify)   $PY verify ;;
cleanup)  $PY cleanup ;;

fingerprint)
  docker exec -i supabase-db psql -X -U supabase_admin -d postgres -At -v ON_ERROR_STOP=1 < "$DH/host/fingerprint.sql"
  ;;

key-recovery-tested)
  # Runbook §4 proof on this host: the owner's key opened the newest off-site point and every hash matched.
  python3 - "${1:?receipt path}" <<'PY'
import json, sys, pathlib
st = json.loads(pathlib.Path('/var/lib/rora-restore/state.json').read_text())
if not (st.get('hashedFiles') and st.get('decryptedAt') and st.get('point')): raise SystemExit('{"step":"key-recovery-tested","ok":false,"code":"no_decryption_on_record"}')
p = pathlib.Path('/etc/rora-recovery/config.json'); c = json.loads(p.read_text())
c['keyRecoveryTested'] = True
c['keyRecoveryEvidence'] = {'proof': 'runbook section 4, installer v2 install', 'point': st['point'], 'pointSha256': st['pointSha256'],
                            'offhost': True, 'decryptedAt': st['decryptedAt'], 'hashesVerified': st['hashedFiles'], 'receipt': sys.argv[1]}
p.write_text(json.dumps(c, indent=2) + '\n')
print(json.dumps({'step': 'key-recovery-tested', 'ok': True, **c['keyRecoveryEvidence']}))
PY
  ;;

close-public-ssh)
  # Only after the operator proved SSH over the tailnet (the driver does, before calling this).
  install -d -m 0755 /etc/rora && touch /etc/rora/public-ssh-closed
  ufw delete allow OpenSSH >/dev/null 2>&1 || true
  rules=$(ufw status | grep -c 'ALLOW' || true); ts=$(ufw status | grep -c 'on tailscale0' || true)
  [ "$rules" -eq "$ts" ] || die close-public-ssh public_rule_remains
  ok close-public-ssh "\"ufwAllowRules\":$rules,\"allTailscale0\":true"
  ;;

wipe)
  # Candidate only. Removes the restored stack and data, keeps the host, the tailnet identity and the secrets.
  # Never the serving host: it is the one named rora-data-vps, and its role is not candidate. A candidate the owner
  # has already tagged tag:rora-data-host for promote (step 0) is still a candidate and may be wiped.
  ts_self | grep -q '"name": "rora-data-vps\.' && die wipe refusing_the_serving_name
  [ "$(role)" = candidate ] || die wipe "host_role_is_$(role)"
  [ -d /opt/rora-data/supabase ] && compose_dir down -v --remove-orphans >/dev/null 2>&1 || true
  [ -d /opt/rora-data/private-dns ] && dns_dir down --remove-orphans >/dev/null 2>&1 || true
  # Whatever compose missed (a container in a restart loop, or a project whose directory is already gone): every
  # container and volume of a Rora compose project. A container left behind recreates its bind sources as empty
  # directories once they are removed below (a `Corefile` directory, #2977).
  rora_containers() { for id in $(docker ps -aq); do case "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$id" 2>/dev/null)" in /opt/rora-data/*) echo "$id" ;; esac; done; }
  for id in $(rora_containers); do docker rm -f -v "$id" >/dev/null; done
  for project in supabase rora-private-dns; do docker volume ls -q --filter "label=com.docker.compose.project=$project" | xargs -r docker volume rm >/dev/null; done
  [ -z "$(rora_containers)" ] || die wipe rora_containers_remain
  rm -rf /opt/rora-data/supabase /opt/rora-data/private-dns
  [ -d /var/lib/rora-restore ] && find /var/lib/rora-restore -type f -exec shred -n 1 -u {} + 2>/dev/null; rm -rf /var/lib/rora-restore
  ok wipe "\"containers\":$(docker ps -aq | wc -l)"
  ;;

# ── promote / rollback helpers (run on the old or the new host) ─────────────────────────────────────
freeze)
  # Write-freeze on the serving host: inbound tailnet packets to the data ports are dropped in raw PREROUTING,
  # ahead of every other chain. (Tailscale's ts-forward is first in FORWARD and ACCEPTs all of tailscale0, so a
  # DOCKER-USER rule would never see them.) Restarting the gateway and the pooler cuts the open connections.
  # Local access keeps working: the recovery job reaches its own gateway through lo, never tailscale0.
  systemctl disable --now rora-uptime.timer >/dev/null 2>&1 || true
  iptables -t raw -C PREROUTING -i tailscale0 -p tcp -m multiport --dports 8000,6543 -m comment --comment rora-freeze -j DROP 2>/dev/null \
    || iptables -t raw -I PREROUTING 1 -i tailscale0 -p tcp -m multiport --dports 8000,6543 -m comment --comment rora-freeze -j DROP
  docker restart supabase-envoy supabase-pooler >/dev/null
  for c in supabase-envoy supabase-pooler; do
    for _ in $(seq 1 60); do [ "$(docker inspect -f '{{.State.Health.Status}}' "$c")" = healthy ] && break; sleep 2; done
  done
  ok freeze "\"rules\":$(iptables -t raw -S PREROUTING | grep -c rora-freeze),\"at\":\"$(date -u +%FT%TZ)\""
  ;;
unfreeze)
  while iptables -t raw -S PREROUTING | grep -q rora-freeze; do iptables -t raw -D PREROUTING $(iptables -t raw -S PREROUTING | grep -m1 rora-freeze | sed 's/^-A PREROUTING //'); done
  ok unfreeze "\"rules\":$(iptables -t raw -S PREROUTING | grep -c rora-freeze || true)"
  ;;
point)
  # A fresh point from the recovery job itself (sealed, copied off-site and verified, as every night).
  systemctl start rora-recovery.service || true   # the status file says how it went
  python3 -c 'import json; s=json.load(open("/var/lib/rora-recovery/status.json")); o=s.get("offhost") or {}; ok=s.get("state")=="succeeded" and o.get("state")=="copied" and o.get("point")==s.get("point"); print(json.dumps({"step":"point","ok":ok,"point":s.get("point"),"bytes":s.get("bytes"),"objects":s.get("objects"),"offhost":o.get("state"),"verified":o.get("verified"),"seconds":s.get("durationSeconds")})); raise SystemExit(0 if ok else 1)'
  ;;
stack-stop)
  # Stopped, never removed: containers, volumes and data stay for a rollback until the owner cancels the host.
  systemctl disable rora-data-plane.service >/dev/null 2>&1 || true
  compose_dir stop >/dev/null 2>&1; dns_dir stop >/dev/null 2>&1 || true
  ok stack-stop "\"running\":$(docker ps -q | wc -l),\"stopped\":$(docker ps -aq --filter status=exited | wc -l)"
  ;;
stack-start)
  systemctl enable rora-data-plane.service >/dev/null 2>&1
  "$0" stack-up
  ;;
rename)
  name=${1:?name}; tailscale set --hostname="$name"
  for _ in $(seq 1 40); do ts_self | grep -q "\"name\": \"$name\." && break; sleep 3; done
  ts_self | grep -q "\"name\": \"$name\." || die rename "tailnet_name_not_$name"
  ok rename "\"self\":$(ts_self)"
  ;;
await-host-tag)
  # Promote step 0: the owner has flipped this candidate's tag to tag:rora-data-host in the admin console (or a
  # host-tagged key is in /root/rora-secrets/tailnet-authkey-host). Waits up to 10 minutes; the role stays candidate.
  [ "$(role)" = candidate ] || die await-host-tag "host_role_is_$(role)"
  if ! is_production && secret_ok "$SECRETS/tailnet-authkey-host"; then
    sed -i 's/\r//g' "$SECRETS/tailnet-authkey-host"
    tailscale up --force-reauth --auth-key="file:$SECRETS/tailnet-authkey-host" --hostname=rora-data-candidate --advertise-tags=tag:rora-data-host --ssh --operator="$OPERATOR" >/dev/null
  fi
  for _ in $(seq 1 200); do is_production && break; sleep 3; done
  is_production || die await-host-tag tag_rora_data_host_not_present
  ok await-host-tag "\"self\":$(ts_self),\"role\":\"$(role)\""
  ;;

bridge-latency)
  # The Railway bridges (tag:rora-backend-egress) as this host sees them over the tailnet. Only a node tagged
  # tag:rora-data-host can see them, so a candidate measures this at promote step 0, before any freeze.
  ts_json | python3 -c '
import json, sys
peers = (json.load(sys.stdin).get("Peer") or {}).values()
for p in peers:
    if "tag:rora-backend-egress" in (p.get("Tags") or []) and p.get("TailscaleIPs"):
        print(p["TailscaleIPs"][0], (p.get("HostName") or "bridge").replace(" ", "_"))' > /run/rora-bridges
  [ -s /run/rora-bridges ] || die bridge-latency no_bridge_visible_tag_rora_data_host_missing
  out='['
  while read -r ip name; do
    pongs=$(tailscale ping --until-direct=false -c 10 --timeout 3s "$ip" </dev/null 2>/dev/null || true)
    ms=$(printf '%s\n' "$pongs" | sed -n 's/.* in \([0-9.]*\)ms.*/\1/p')
    [ -n "$ms" ] || die bridge-latency "no_pong_from_${name//[^a-z-]/}"
    via=$(printf '%s\n' "$pongs" | grep -c 'via DERP' || true)
    stats=$(printf '%s\n' $ms | sort -n | awk '{a[NR]=$1} END {printf "\"pongs\":%d,\"minMs\":%s,\"medianMs\":%s,\"maxMs\":%s", NR, a[1], a[int((NR+1)/2)], a[NR]}')
    median=$(printf '%s\n' $ms | sort -n | awk '{a[NR]=$1} END {print a[int((NR+1)/2)]}')
    awk -v m="$median" -v max="${RORA_BRIDGE_MAX_MS:-40}" 'BEGIN {exit !(m < max)}' || die bridge-latency "median_over_${RORA_BRIDGE_MAX_MS:-40}ms_${name//[^a-z-]/}"
    out="$out{\"bridge\":\"$name\",$stats,\"viaRelay\":$via},"
  done < /run/rora-bridges
  rm -f /run/rora-bridges
  ok bridge-latency "\"bridges\":${out%,}]"
  ;;

retag-host)
  # The new host becomes the production role. Its tag:rora-data-host is normally already there (the owner's
  # console flip before promote, checked at step 0). With a host-tagged key in /root/rora-secrets/tailnet-authkey-host
  # this is a re-authentication; otherwise it waits for the tag (up to 10 minutes).
  if ! is_production && secret_ok "$SECRETS/tailnet-authkey-host"; then
    sed -i 's/\r//g' "$SECRETS/tailnet-authkey-host"
    tailscale up --force-reauth --auth-key="file:$SECRETS/tailnet-authkey-host" --hostname=rora-data-vps --advertise-tags=tag:rora-data-host --ssh --operator="$OPERATOR" >/dev/null
  fi
  for _ in $(seq 1 200); do is_production && break; sleep 3; done
  is_production || die retag-host tag_rora_data_host_not_present
  set_role production
  ok retag-host "\"self\":$(ts_self)"
  ;;
timers-on)
  systemctl enable --now rora-recovery.timer rora-uptime.timer >/dev/null 2>&1
  ok timers-on "\"recovery\":\"$(systemctl is-active rora-recovery.timer)\",\"uptime\":\"$(systemctl is-active rora-uptime.timer)\""
  ;;
timers-off)
  systemctl disable --now rora-recovery.timer rora-uptime.timer >/dev/null 2>&1 || true
  ok timers-off "\"recovery\":\"$(systemctl is-active rora-recovery.timer || true)\",\"uptime\":\"$(systemctl is-active rora-uptime.timer || true)\""
  ;;
shred-secrets)
  # After promote: the serving host must not hold the key that opens its own points (runbook §2).
  n=0; for f in "$SECRETS"/*; do [ -f "$f" ] && shred -u "$f" && n=$((n + 1)); done
  ok shred-secrets "\"shredded\":$n"
  ;;
status)
  ok status "\"host\":\"$(hostname)\",\"self\":$(ts_self),\"role\":\"$(role)\",\"running\":$(docker ps -q 2>/dev/null | wc -l),\"dataPlane\":\"$(systemctl is-enabled rora-data-plane.service 2>/dev/null || true)\",\"recoveryTimer\":\"$(systemctl is-enabled rora-recovery.timer 2>/dev/null || true)\",\"uptimeTimer\":\"$(systemctl is-enabled rora-uptime.timer 2>/dev/null || true)\",\"freezeRules\":$(iptables -t raw -S PREROUTING 2>/dev/null | grep -c rora-freeze || true),\"publicSshClosed\":$([ -e /etc/rora/public-ssh-closed ] && echo true || echo false)"
  ;;
*)
  die host "unknown_step_${step//[^a-z-]/}"
  ;;
esac
