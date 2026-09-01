#!/usr/bin/env node

import dns from 'node:dns/promises';
import net from 'node:net';

const mode = process.argv.includes('--json') ? 'json' : 'human';
const host = process.env.MANAGED_PGHOST || '';
const port = Number(process.env.MANAGED_PGPORT || 5432);
const timeoutMs = Number(process.env.STANDBY_CONNECT_TIMEOUT_MS || 5000);

if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
  process.stderr.write('direct source probe: MANAGED_PGHOST and a valid MANAGED_PGPORT are required\n');
  process.exit(2);
}

const poolerRejected = /(^|\.)pooler\.supabase\.com$/i.test(host) || port === 6543;
let addresses = [];
try {
  addresses = await dns.lookup(host, { all: true, verbatim: true });
} catch (error) {
  const result = {
    status: 'BLOCKED', host, port, endpointClass: poolerRejected ? 'POOLER_REJECTED' : 'DIRECT_CANDIDATE',
    addresses: [], tcp: 'DNS_ERROR', errorCode: error.code || 'DNS_ERROR',
  };
  process.stdout.write(mode === 'json' ? `${JSON.stringify(result)}\n` : `Direct source: BLOCKED — DNS lookup failed for ${host}.\n`);
  process.exit(1);
}

if (poolerRejected) {
  const result = {
    status: 'BLOCKED', host, port, endpointClass: 'POOLER_REJECTED',
    addresses: addresses.map(({ address, family }) => ({ address, family })),
    tcp: 'NOT_ATTEMPTED', reason: 'pooler endpoints cannot carry logical replication',
  };
  process.stdout.write(mode === 'json'
    ? `${JSON.stringify(result)}\n`
    : `Direct source: BLOCKED — ${host}:${port} is a pooler endpoint, not a replication source.\n`);
  process.exit(1);
}

function connect(address, family) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: address, port, family, timeout: timeoutMs });
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ address, family, ...result });
    };
    socket.once('connect', () => finish({ status: 'REACHABLE' }));
    socket.once('timeout', () => finish({ status: 'TIMEOUT' }));
    socket.once('error', (error) => finish({ status: 'ERROR', errorCode: error.code || 'ERROR' }));
  });
}

const attempts = await Promise.all(addresses.map(({ address, family }) => connect(address, family)));
const reachable = attempts.find((attempt) => attempt.status === 'REACHABLE');
const result = {
  status: reachable ? 'GREEN' : 'BLOCKED',
  host,
  port,
  endpointClass: 'DIRECT_CANDIDATE',
  addresses: addresses.map(({ address, family }) => ({ address, family })),
  attempts,
  tcp: reachable ? 'REACHABLE' : 'UNREACHABLE',
  reason: reachable ? 'a direct PostgreSQL socket is reachable' : 'no resolved direct address is reachable',
};

if (mode === 'json') {
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else {
  process.stdout.write(`Direct source: ${result.status} — ${host}:${port}\n`);
  for (const attempt of attempts) {
    process.stdout.write(`  ${attempt.address} IPv${attempt.family}: ${attempt.status}${attempt.errorCode ? ` (${attempt.errorCode})` : ''}\n`);
  }
}
process.exit(reachable ? 0 : 1);
