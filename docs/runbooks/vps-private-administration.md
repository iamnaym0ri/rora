# VPS Private Administration

This runbook records the certified administration and transport contract for
`rora-data-vps`. It does not authorize a production cutover.

## Supported paths

- Administration: an authorized operator identity uses Tailscale SSH to
  `ubuntu@rora-data-vps`.
- Gateway: Tailscale MagicDNS resolves the VPS and the backend bridge uses its
  Tailnet IPv4 path to TCP `8000`.
- Supavisor transaction pool: the same Tailnet IPv4 path to TCP `6543`.
- Raw host TCP `5432`: unpublished.
- Tailnet IPv6 publication for `8000` and `6543`: not required.
- OVH global IPv6: retained for host and database-container outbound access.
- Tailscale Serve and Funnel: disabled.

## Public SSH closure

Public TCP `22` is closed by omitting the UFW `OpenSSH` allow while retaining
the IPv4 and IPv6 `tailscale0` allows. `sshd` may continue listening on wildcard
addresses; UFW's default inbound policy blocks the public interfaces.

After Tailnet SSH has been proved from an authorized operator device, persist
the closed state before removing the public rule:

```bash
sudo install -d -m 0755 /etc/rora
sudo install -m 0644 /dev/null /etc/rora/public-ssh-closed
sudo ufw --force delete allow OpenSSH
```

`infra/vps/bootstrap-host.sh` checks the marker after its UFW reset and will not
reopen public SSH when the marker exists.

Verify from separate sessions before releasing the rollback connection:

```bash
tailscale ssh ubuntu@rora-data-vps 'id -un; hostname; tailscale ip -4'
ssh -o BatchMode=yes -o ConnectTimeout=5 ubuntu@40.160.137.98 true
sudo ufw status numbered verbose
sudo tailscale serve status
sudo tailscale funnel status
```

Expected: Tailnet SSH succeeds; public IPv4 SSH times out; UFW lists only the
IPv4/IPv6 `tailscale0` allows; Serve and Funnel report no configuration.

## Rollback

Use the still-open rollback session, OVH console, or rescue environment:

```bash
sudo ufw allow OpenSSH
sudo rm /etc/rora/public-ssh-closed
sudo ufw status numbered verbose
```

Removing the marker is required during rollback so a later bootstrap run does
not close the restored public rule again.
