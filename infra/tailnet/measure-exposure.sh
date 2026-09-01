#!/usr/bin/env bash
# Rora data-host exposure matrix.
#
# Answers one question from four vantage points: who can open a TCP connection
# to :8000, :5432, :6543, :53 and :4367 on the data host?
#
#   127.0.0.1        the host itself — the only place the data ports are bound
#   WSL eth0         the Linux VM's routable address
#   Windows LAN IP   what the rest of the house can see
#   Tailnet member   an ordinary tagged-nothing device, ACL-gated
#
# The egress identity (tag:rora-backend-egress) is measured separately, from
# inside Railway, because nothing on this host carries that tag.
#
# A "connect" here is a real completed TCP handshake, not a ping and not a port
# scan heuristic. `timeout` means the packet was dropped, which is what an ACL
# deny and a closed interface both look like from outside — the point of the
# four vantage points is to tell those apart by where the answer changes.
set -uo pipefail

PORTS=(8000 5432 6543 53 4367)
PS='/mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe'

probe_linux() {  # host port -> OPEN | REFUSED | BLOCKED
  local host="$1" port="$2"
  if timeout 4 bash -c "exec 3<>/dev/tcp/$host/$port" 2>/dev/null; then
    echo OPEN
  else
    case $? in
      124) echo BLOCKED ;;
      *)   echo REFUSED ;;
    esac
  fi
}

row() { printf '  %-26s' "$1"; shift; for v in "$@"; do printf '%-10s' "$v"; done; echo; }

TAILNET_IP="$(tailscale ip -4 2>/dev/null | head -1)"
ETH0="$(ip -4 -o addr show eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1)"
WIN_IP="$($PS -NoProfile -Command '(Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -notmatch "Loopback|Tailscale|WSL|vEthernet" -and
                 $_.IPAddress -notmatch "^169\." } |
  Select-Object -First 1).IPAddress' 2>/dev/null | tr -d '\r\n ')"

echo "  data host tailnet IPv4 : ${TAILNET_IP:-<none>}"
echo "  WSL eth0               : ${ETH0:-<none>}"
echo "  Windows LAN IPv4       : ${WIN_IP:-<none>}"
echo
row "source \\ port" "${PORTS[@]}"
echo "  $(printf '%.0s-' {1..76})"

vals=(); for p in "${PORTS[@]}"; do vals+=("$(probe_linux 127.0.0.1 "$p")"); done
row "127.0.0.1 (on host)" "${vals[@]}"

if [ -n "$ETH0" ]; then
  vals=(); for p in "${PORTS[@]}"; do vals+=("$(probe_linux "$ETH0" "$p")"); done
  row "WSL eth0 direct" "${vals[@]}"
fi

if [ -n "$TAILNET_IP" ]; then
  vals=(); for p in "${PORTS[@]}"; do vals+=("$(probe_linux "$TAILNET_IP" "$p")"); done
  row "tailnet IP (from host)" "${vals[@]}"
fi

# From Windows: the LAN address, then the tailnet address as an ordinary member.
if [ -n "$WIN_IP" ]; then
  cat > /mnt/c/Windows/Temp/rora-exposure.ps1 <<'PSEOF'
param([string]$Targets, [string]$Ports)
function Probe($ip, $port, $ms) {
  $c = New-Object System.Net.Sockets.TcpClient
  try {
    $ar = $c.BeginConnect($ip, $port, $null, $null)
    if ($ar.AsyncWaitHandle.WaitOne($ms, $false)) {
      try { $c.EndConnect($ar); return "OPEN" } catch { return "REFUSED" }
    } else { return "BLOCKED" }
  } catch { return "ERROR" } finally { $c.Close() }
}
foreach ($t in $Targets.Split(",")) {
  $out = @()
  foreach ($p in $Ports.Split(",")) { $out += (Probe $t ([int]$p) 4000) }
  "$t|" + ($out -join ",")
}
PSEOF
  IFS=, ; port_csv="${PORTS[*]}" ; unset IFS
  $PS -NoProfile -ExecutionPolicy Bypass -File 'C:\Windows\Temp\rora-exposure.ps1' \
      -Targets "$WIN_IP,$TAILNET_IP" -Ports "$port_csv" 2>/dev/null | tr -d '\r' |
  while IFS='|' read -r target results; do
    [ -z "$target" ] && continue
    label="Windows -> LAN IP"
    [ "$target" = "$TAILNET_IP" ] && label="Tailnet member -> data host"
    IFS=, read -ra arr <<< "$results"
    row "$label" "${arr[@]}"
  done
fi

echo
echo "  tag:rora-backend-egress    measured separately from Railway (see report)"
