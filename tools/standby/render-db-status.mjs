#!/usr/bin/env node

import fs from 'node:fs';

function fail(message) {
  process.stderr.write(`standby status renderer: ${message}\n`);
  process.exit(2);
}

const [primaryPath, standbyPath, mode = 'human'] = process.argv.slice(2);
if (!primaryPath || !standbyPath || !['human', 'json'].includes(mode)) {
  fail('usage: render-db-status.mjs PRIMARY_JSON STANDBY_JSON [human|json]');
}

let primary;
let standby;
try {
  primary = JSON.parse(fs.readFileSync(primaryPath, 'utf8'));
  standby = JSON.parse(fs.readFileSync(standbyPath, 'utf8'));
} catch (error) {
  fail(`invalid status JSON: ${error.message}`);
}

const warningBytes = Number(process.env.STANDBY_WAL_WARNING_BYTES || 1073741824);
const criticalBytes = Number(process.env.STANDBY_WAL_CRITICAL_BYTES || 5368709120);
if (!Number.isSafeInteger(warningBytes) || !Number.isSafeInteger(criticalBytes)
    || warningBytes < 1 || criticalBytes <= warningBytes) {
  fail('WAL thresholds must be positive integers and critical must exceed warning');
}

const retainedWalBytes = Number(primary.retainedWalBytes || 0);
const messageReceiptAgeSeconds = standby.messageReceiptAgeSeconds == null
  ? null
  : Number(standby.messageReceiptAgeSeconds);
let walState = 'GREEN';
if (retainedWalBytes >= criticalBytes) walState = 'CRITICAL';
else if (retainedWalBytes >= warningBytes) walState = 'WARNING';

let status;
let reason;
if (!primary.publicationExists && !primary.slotExists && !standby.subscriptionExists) {
  status = 'PREPARED_NOT_ACTIVE';
  reason = 'no publication, slot, or subscription exists';
} else if (!primary.publicationExists || !primary.slotExists || !standby.subscriptionExists) {
  status = 'BLOCKED_PARTIAL_STATE';
  reason = 'publication, slot, and subscription state is inconsistent';
} else if (!standby.subscriptionEnabled || !primary.slotActive
    || !['streaming', 'catchup'].includes(standby.workerStatus)) {
  status = 'DEGRADED';
  reason = 'replication objects exist but the subscriber is not healthy';
} else if (walState === 'CRITICAL') {
  status = 'CRITICAL';
  reason = 'retained WAL crossed the critical threshold';
} else if (messageReceiptAgeSeconds != null && messageReceiptAgeSeconds > 60) {
  status = 'WARNING';
  reason = 'latest subscriber message is older than the proposed 60-second database RPO';
} else {
  status = walState === 'WARNING' ? 'WARNING' : 'GREEN';
  reason = walState === 'WARNING'
    ? 'replication is active but retained WAL crossed the warning threshold'
    : 'replication objects and worker are active';
}

const result = {
  status,
  reason,
  publicationExists: Boolean(primary.publicationExists),
  slotExists: Boolean(primary.slotExists),
  slotActive: Boolean(primary.slotActive),
  subscriptionExists: Boolean(standby.subscriptionExists),
  subscriptionEnabled: Boolean(standby.subscriptionEnabled),
  workerStatus: standby.workerStatus || null,
  retainedWalBytes,
  walState,
  warningBytes,
  criticalBytes,
  primaryServerVersionNum: primary.serverVersionNum,
  standbyServerVersionNum: standby.serverVersionNum,
  primaryWalLevel: primary.walLevel,
  restartLsn: primary.restartLsn || null,
  confirmedFlushLsn: primary.confirmedFlushLsn || null,
  receivedLsn: standby.receivedLsn || null,
  latestEndLsn: standby.latestEndLsn || null,
  lastMessageReceiptTime: standby.lastMessageReceiptTime || null,
  messageReceiptAgeSeconds,
};

if (mode === 'json') {
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else {
  process.stdout.write([
    `Database standby: ${status}`,
    `  ${reason}`,
    `  publication=${result.publicationExists} slot=${result.slotExists} slot_active=${result.slotActive}`,
    `  subscription=${result.subscriptionExists} enabled=${result.subscriptionEnabled} worker=${result.workerStatus || 'none'}`,
    `  retained_wal_bytes=${retainedWalBytes} wal_state=${walState}`,
    `  message_receipt_age_seconds=${messageReceiptAgeSeconds ?? 'unknown'}`,
    `  primary_pg=${result.primaryServerVersionNum} standby_pg=${result.standbyServerVersionNum}`,
  ].join('\n') + '\n');
}

if (['GREEN', 'WARNING', 'PREPARED_NOT_ACTIVE'].includes(status)) process.exit(0);
process.exit(1);
