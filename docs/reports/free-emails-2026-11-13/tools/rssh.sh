#!/bin/sh
# Run a command inside the live Rora API container (Railway service "rora"); keys stay on Railway.
# The User is the Railway service-instance address printed by `railway ssh config`.
exec ssh -T -i "$HOME/.ssh/rora-railway-ops" -o IdentitiesOnly=yes -o UserKnownHostsFile="$HOME/.ssh/rora-railway-known_hosts" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o LogLevel=ERROR 4a63404f-4a73-4a64-a293-aeb099419bce@ssh.railway.com "$@"
