#!/usr/bin/env python3
"""Rora uptime checker (2.2.19z, owner 23 Nov 2026: "I want an uptime monitor set up in the admin portal").

Runs on the data VPS, outside Railway and Vercel, once a minute (rora-uptime.timer). Each run:
  1. checks every target at once, 10 s timeout each, with its own user agent (Cloudflare challenges a bare curl/urllib
     agent from a datacenter address, which would read as an outage);
     plus one database check, `media-queue` (#2729): it fails `backlog_stale` when a media or embedding job has waited
     for the embed worker longer than 10 minutes (the worker sleeps between requests, so its heartbeat can't tell);
     plus one local check, `recovery` (#2989): it fails when the nightly recovery point failed, its off-site copy
     failed, or no good point was made within 26 hours (read from the recovery job's root-only status file);
  2. records each result in production (public.uptime_record_check_v1, migration 68) through
     `docker exec supabase-db psql -U postgres`; the database opens an incident on the 2nd failure in a row and closes
     it on the first pass;
  3. emails every owed alert (public.uptime_alerts_due_v1) through Resend to the operator address, and records it;
  4. once an hour, deletes checks older than 90 days (public.uptime_prune_v1).

Secrets live in /etc/rora-uptime/alert.env (root, 0600): RESEND_API_KEY (send-only), EMAIL_FROM_ADDRESS, ALERT_TO,
PRIV_PORTAL_TOKEN. They are never logged, never stored in the database and never put in an email. The admin portal is
served by the API at a concealed path, so its check needs the token; its URL is never written anywhere.

If the data VPS (or its database) is down, this checker cannot run or record: the API sends the same alert itself after
2 minutes without the database (roraArch/services/databaseOutageAlert.js). If both are down at once, nobody alerts.

  uptime-check.py                 one run (the timer's)
  uptime-check.py --test-incident a dry run: a TEST target fails twice (one email marked TEST), then passes (closed,
                                  no second email). Real rows, flagged is_test, shown as TEST in the portal.
"""
import argparse, concurrent.futures, datetime, json, os, re, subprocess, sys, time, urllib.error, urllib.request

SECRETS_PATH = '/etc/rora-uptime/alert.env'
USER_AGENT = 'RoraUptime/1.0 (+data-vps; https://rorasocial.com)'
TIMEOUT_S = 10
READ_LIMIT = 256 * 1024
TARGET_RE = re.compile(r'^[a-z][a-z0-9-]{1,31}$')
ERROR_RE = re.compile(r'^[a-z0-9_]{1,40}$')
TOKEN_RE = re.compile(r'^[A-Za-z0-9_-]{8,200}$')

LABELS = {
    'api': 'API (api.rorasocial.com/health)',
    'app': 'Web app (app.rorasocial.com)',
    'site': 'Website (rorasocial.com)',
    'admin': 'Admin portal (served by the API)',
    'media-queue': 'Media screening queue (embed worker)',
    'recovery': 'Nightly backup (recovery point)',
    'test-dryrun': 'TEST target (dry run)',
}


def targets(secrets):
    """The four production targets. `expect` is what a passing body must contain."""
    out = [
        {'key': 'api', 'url': 'https://api.rorasocial.com/health', 'kind': 'health'},
        {'key': 'app', 'url': 'https://app.rorasocial.com/', 'kind': 'html', 'expect': '<html'},
        {'key': 'site', 'url': 'https://rorasocial.com/', 'kind': 'html', 'expect': '<html'},
    ]
    token = secrets.get('PRIV_PORTAL_TOKEN', '')
    if TOKEN_RE.match(token):
        out.append({'key': 'admin', 'url': f'https://api.rorasocial.com/p/{token}/', 'kind': 'html', 'expect': 'data-portal-base'})
    return out


def load_secrets(path=SECRETS_PATH):
    values = {}
    try:
        with open(path, encoding='utf-8') as handle:
            for line in handle:
                line = line.strip()
                if not line or line.startswith('#') or '=' not in line:
                    continue
                key, value = line.split('=', 1)
                values[key.strip()] = value.strip().strip('"').strip("'")
    except FileNotFoundError:
        pass
    return values


def classify(kind, status, headers, body, expect=None):
    """(ok, error_code) for one response. Never looks at anything a secret could be in."""
    headers = {k.lower(): v for k, v in (headers or {}).items()}
    if status == 403 and headers.get('cf-mitigated', '').lower() == 'challenge':
        return False, 'edge_challenge'
    if status != 200:
        return False, f'http_{status}' if isinstance(status, int) and 100 <= status <= 599 else 'http_invalid'
    text = body.decode('utf-8', 'replace') if isinstance(body, (bytes, bytearray)) else str(body or '')
    if kind == 'health':
        try:
            payload = json.loads(text)
        except ValueError:
            return False, 'bad_body'
        return (True, None) if isinstance(payload, dict) and payload.get('status') == 'ok' else (False, 'status_not_ok')
    if expect and expect.lower() not in text.lower():
        return False, 'bad_body'
    return True, None


def error_code_for(exc):
    reason = getattr(exc, 'reason', exc)
    text = f'{type(reason).__name__} {reason}'.lower()
    if isinstance(reason, TimeoutError) or 'timed out' in text or 'timeout' in text:
        return 'timeout'
    if 'ssl' in text or 'certificate' in text:
        return 'tls_error'
    if 'name or service not known' in text or 'getaddrinfo' in text or 'temporary failure in name resolution' in text:
        return 'dns_failed'
    if 'refused' in text or 'reset' in text or 'unreachable' in text or 'connection' in text:
        return 'connect_failed'
    return 'request_failed'


class _NoRedirectLoop(urllib.request.HTTPRedirectHandler):
    max_redirections = 3


def fetch(target, timeout=TIMEOUT_S):
    """One check. Returns a dict with no URL in it."""
    request = urllib.request.Request(target['url'], headers={
        'User-Agent': USER_AGENT, 'Accept': 'application/json' if target['kind'] == 'health' else 'text/html',
        'Cache-Control': 'no-cache'})
    opener = urllib.request.build_opener(_NoRedirectLoop())
    started = time.monotonic()
    status, headers, body = None, {}, b''
    try:
        with opener.open(request, timeout=timeout) as response:
            status, headers, body = response.status, dict(response.headers.items()), response.read(READ_LIMIT)
    except urllib.error.HTTPError as exc:
        status, headers = exc.code, dict(exc.headers.items()) if exc.headers else {}
        try:
            body = exc.read(READ_LIMIT)
        except Exception:  # noqa: BLE001 - the body of a failure is never needed
            body = b''
    except Exception as exc:  # noqa: BLE001 - every transport failure is a failed check with a constant code
        latency = int((time.monotonic() - started) * 1000)
        return {'target': target['key'], 'ok': False, 'http_status': None, 'latency_ms': min(latency, 120000), 'error_code': error_code_for(exc)}
    latency = int((time.monotonic() - started) * 1000)
    ok, error = classify(target['kind'], status, headers, body, target.get('expect'))
    return {'target': target['key'], 'ok': ok, 'http_status': status if isinstance(status, int) and 100 <= status <= 599 else None,
            'latency_ms': min(latency, 120000), 'error_code': error}


# ── Media queue (#2729): work waiting for the embed worker, read in the database ──────────────────────────────────────
# The worker sleeps between requests (Railway App Sleeping), so its heartbeat is stale every quiet night and says
# nothing. What users feel is work that waits: a picture or video not screened, a post not embedded. The API wakes the
# worker on every upload and re-wakes it for any pending media job, so a job older than 10 minutes means the wake path
# itself is failing. Due time: a pending media job's `available_at` (a backed-off retry isn't late yet), a claim's
# `claimed_at`, an embedding job's `created_at`, a lock's `locked_at`.
BACKLOG_TARGET = {'key': 'media-queue', 'kind': 'backlog'}
BACKLOG_MAX_AGE_S = 600
BACKLOG_SQL = """SELECT coalesce(greatest(0, floor(extract(epoch FROM now() - min(t))))::int, 0) FROM (
  SELECT coalesce(available_at, created_at) AS t FROM public.moderation_media_jobs WHERE status = 'pending'
  UNION ALL SELECT coalesce(claimed_at, updated_at) FROM public.moderation_media_jobs WHERE status = 'claimed'
  UNION ALL SELECT created_at FROM public.verse_embedding_jobs WHERE status = 'pending'
  UNION ALL SELECT coalesce(locked_at, updated_at) FROM public.verse_embedding_jobs WHERE status = 'locked'
) AS waiting;"""


def check_backlog(db):
    """The media-queue check: ok while nothing has waited longer than 10 minutes. Same result shape as fetch()."""
    started = time.monotonic()
    try:
        rows = db(BACKLOG_SQL)
        oldest = int(rows[0]) if rows else 0
    except Exception as exc:  # noqa: BLE001 - a failed read is a failed check with a constant code
        code = str(exc) if str(exc) in ('database_unreachable', 'database_error') else 'database_error'
        return {'target': BACKLOG_TARGET['key'], 'ok': False, 'http_status': None,
                'latency_ms': min(int((time.monotonic() - started) * 1000), 120000), 'error_code': code}
    ok = oldest <= BACKLOG_MAX_AGE_S
    return {'target': BACKLOG_TARGET['key'], 'ok': ok, 'http_status': None,
            'latency_ms': min(int((time.monotonic() - started) * 1000), 120000), 'error_code': None if ok else 'backlog_stale'}


# ── Recovery point (#2989) ─────────────────────────────────────────────────────────────────────────────────────────
# The nightly point (rora-recovery.timer, 04:15 UTC) writes its result to a root-only status file on this host. Until
# #2989 a failed point showed only there (the new data host's first night failed unseen, #2986). Now a failed run, a
# failed off-site copy or no good point within 26 hours fails this target; the database opens an incident on the 2nd
# failing minute and the owner gets the same email as for an outage, then the close email once a point succeeds.
# Constant codes only: point names and times never leave this host.
RECOVERY_TARGET = {'key': 'recovery', 'kind': 'recovery'}
RECOVERY_STATUS = '/var/lib/rora-recovery/status.json'
RECOVERY_MAX_AGE = datetime.timedelta(hours=26)


def _when(value):
    try:
        at = datetime.datetime.fromisoformat(str(value).replace('Z', '+00:00'))
        return at if at.tzinfo else None
    except (TypeError, ValueError):
        return None


def recovery_error(status, now):
    """None when the newest point is good and fresh, else one constant code."""
    if not isinstance(status, dict):
        return 'recovery_status_unreadable'
    if status.get('state') != 'succeeded':
        return 'backup_failed'
    completed = _when(status.get('completedAt'))
    if completed is None or now - completed > RECOVERY_MAX_AGE:
        return 'point_stale'
    offhost = status.get('offhost')
    if offhost is not None:
        if not isinstance(offhost, dict) or offhost.get('state') != 'copied':
            return 'offhost_copy_failed'
        copied = _when(offhost.get('lastCopiedAt'))
        if copied is None or now - copied > RECOVERY_MAX_AGE:
            return 'offhost_stale'
    if (status.get('review') or {}).get('required'):
        return 'review_required'
    return None


def check_recovery(path=RECOVERY_STATUS, now=None):
    """The recovery check. Same result shape as fetch()."""
    started = time.monotonic()
    now = now or datetime.datetime.now(datetime.timezone.utc)
    try:
        with open(path, encoding='utf-8') as source:
            code = recovery_error(json.load(source), now)
    except FileNotFoundError:
        code = 'recovery_status_missing'
    except (OSError, ValueError):
        code = 'recovery_status_unreadable'
    return {'target': RECOVERY_TARGET['key'], 'ok': code is None, 'http_status': None,
            'latency_ms': min(int((time.monotonic() - started) * 1000), 120000), 'error_code': code}


# ── Database (docker exec psql as postgres; values are validated, then quoted) ──────────────────────────────────────
def lit_text(value, pattern):
    if value is None:
        return 'NULL'
    if not isinstance(value, str) or not pattern.match(value):
        raise ValueError('refused literal')
    return "'" + value + "'"


def lit_int(value):
    if value is None:
        return 'NULL'
    if not isinstance(value, int) or isinstance(value, bool):
        raise ValueError('refused integer')
    return str(value)


def lit_time(value):
    if not isinstance(value, datetime.datetime) or value.tzinfo is None:
        raise ValueError('refused time')
    return "'" + value.astimezone(datetime.timezone.utc).isoformat(timespec='milliseconds') + "'::timestamptz"


def record_sql(result, checked_at, is_test=False):
    return ('SELECT public.uptime_record_check_v1(' + ', '.join([
        lit_text(result['target'], TARGET_RE), lit_time(checked_at), 'true' if result['ok'] else 'false',
        lit_int(result['http_status']), lit_int(result['latency_ms']),
        lit_text(None if result['ok'] else result['error_code'], ERROR_RE), 'true' if is_test else 'false']) + ')::text;')


def psql(sql, timeout=30):
    completed = subprocess.run(
        ['docker', 'exec', '-i', 'supabase-db', 'psql', '-X', '-q', '-U', 'postgres', '-d', 'postgres', '-At',
         '-v', 'ON_ERROR_STOP=1', '-c', 'SET application_name = \'rora-uptime\'; SET statement_timeout = \'20s\';', '-f', '-'],
        input=sql.encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout, check=False)
    if completed.returncode != 0:
        raise RuntimeError('database_unreachable' if b'could not connect' in completed.stderr or b'No such container' in completed.stderr
                           else 'database_error')
    return [line for line in completed.stdout.decode().splitlines() if line.strip()]


def due_alerts(db=psql):
    rows = db("SELECT row_to_json(a)::text FROM public.uptime_alerts_due_v1() a;")
    return [json.loads(row) for row in rows]


def mark_alert(incident_id, kind, sent, db=psql):
    if kind not in ('open', 'close'):
        raise ValueError('refused kind')
    db(f"SELECT public.uptime_mark_alert_v1({lit_int(int(incident_id))}, '{kind}', {'true' if sent else 'false'});")


# ── Email ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
def _ts(value):
    if not value:
        return 'unknown'
    return datetime.datetime.fromisoformat(str(value).replace('Z', '+00:00')).astimezone(datetime.timezone.utc).strftime('%d %b %Y %H:%M:%S UTC')


def _minutes(a, b):
    try:
        start = datetime.datetime.fromisoformat(str(a).replace('Z', '+00:00'))
        end = datetime.datetime.fromisoformat(str(b).replace('Z', '+00:00'))
        return max(1, round((end - start).total_seconds() / 60))
    except (TypeError, ValueError):
        return None


def build_email(alert):
    """Subject and text for one owed alert. Names a target label and constant codes only."""
    label = LABELS.get(alert['target'], alert['target'])
    test = bool(alert.get('is_test'))
    prefix = '[TEST] ' if test else ''
    lines = []
    if test:
        lines += ['THIS IS A TEST ALERT from a dry run of the uptime checker. Nothing is down.', '']
    if alert['kind'] == 'open':
        subject = f'{prefix}Rora is DOWN: {label}'
        lines += [f'{label} has failed {alert.get("failed_checks", 2)} checks in a row.',
                  f'First failed check: {_ts(alert.get("started_at"))} (error {alert.get("first_error")}).',
                  f'Incident opened: {_ts(alert.get("opened_at"))} (error {alert.get("last_error")}).',
                  '', 'You will get one more email when it passes again.']
    else:
        minutes = _minutes(alert.get('started_at'), alert.get('closed_at'))
        subject = f'{prefix}Rora is back UP: {label}' + (f' (down about {minutes} min)' if minutes else '')
        lines += [f'{label} passed its check again at {_ts(alert.get("closed_at"))}.',
                  f'It failed from {_ts(alert.get("started_at"))}: {alert.get("failed_checks")} failed checks, '
                  f'first error {alert.get("first_error")}, last error {alert.get("last_error")}.']
        if not alert.get('open_alert_sent'):
            lines += ['', 'The "down" email for this incident could not be sent at the time.']
    lines += ['', 'Details: admin portal > Platform > Uptime.',
              'Sent by the uptime checker on the data server (every 60 s). If the data server itself is down, the API sends '
              'this alert instead after 2 minutes without the database. If both are down at once, no alert is sent.']
    return subject, '\n'.join(lines)


def send_email(secrets, subject, text, timeout=TIMEOUT_S):
    key, sender, to = secrets.get('RESEND_API_KEY', ''), secrets.get('EMAIL_FROM_ADDRESS', ''), secrets.get('ALERT_TO', '')
    if not key or not sender or not to:
        return False, 'alert_route_missing'
    body = json.dumps({'from': sender, 'to': [to], 'subject': subject, 'text': text}).encode()
    request = urllib.request.Request('https://api.resend.com/emails', data=body, method='POST', headers={
        'Authorization': f'Bearer {key}', 'Content-Type': 'application/json', 'User-Agent': USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return (200 <= response.status < 300), f'resend_{response.status}'
    except urllib.error.HTTPError as exc:
        return False, f'resend_{exc.code}'
    except Exception as exc:  # noqa: BLE001
        return False, error_code_for(exc)


def deliver_alerts(secrets, db=psql, send=send_email, log=print):
    sent = []
    for alert in due_alerts(db):
        subject, text = build_email(alert)
        ok, code = send(secrets, subject, text)
        mark_alert(alert['id'], alert['kind'], ok, db)
        sent.append({'incident': alert['id'], 'kind': alert['kind'], 'target': alert['target'], 'test': bool(alert.get('is_test')), 'sent': ok, 'code': code})
    if sent:
        log(json.dumps({'event': 'uptime.alerts', 'alerts': sent}))
    return sent


# ── Runs ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
def run_once(secrets, now=None, db=psql, check=fetch, send=send_email, log=print, backlog=check_backlog, recovery=check_recovery):
    checked_at = (now or datetime.datetime.now(datetime.timezone.utc)).replace(microsecond=0)
    plan = targets(secrets)
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(plan)) as pool:
        results = list(pool.map(check, plan))
    results.append(backlog(db))
    results.append(recovery())
    rows = db('\n'.join(record_sql(result, checked_at) for result in results))
    transitions = [json.loads(row) for row in rows]
    summary = {'event': 'uptime.run', 'at': checked_at.isoformat(), 'checks': [
        {'t': r['target'], 'ok': r['ok'], 's': r['http_status'], 'ms': r['latency_ms'], 'e': r['error_code']} for r in results],
        'transitions': [{'t': r['target'], 'x': t.get('transition'), 'id': t.get('incidentId')}
                        for r, t in zip(results, transitions) if t.get('transition')]}
    log(json.dumps(summary))
    deliver_alerts(secrets, db=db, send=send, log=log)
    if checked_at.minute == 7:
        pruned = db('SELECT public.uptime_prune_v1();')
        log(json.dumps({'event': 'uptime.prune', 'deleted': int(pruned[0]) if pruned else 0}))
    return summary


def test_incident(secrets, db=psql, send=send_email, log=print, sleep=time.sleep):
    """Dry run on target `test-dryrun`: two real failing checks (a closed local port), then a passing one."""
    failing = {'key': 'test-dryrun', 'url': 'http://127.0.0.1:9/', 'kind': 'html', 'expect': '<html'}
    passing = {'key': 'test-dryrun', 'url': 'https://rorasocial.com/', 'kind': 'html', 'expect': '<html'}
    steps = []
    for target in (failing, failing, passing):
        result = fetch(target)
        at = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        row = json.loads(db(record_sql(result, at, is_test=True))[0])
        steps.append({'ok': result['ok'], 'e': result['error_code'], 'x': row.get('transition'), 'id': row.get('incidentId')})
        if row.get('transition') == 'opened':
            deliver_alerts(secrets, db=db, send=send, log=log)
        sleep(2)
    deliver_alerts(secrets, db=db, send=send, log=log)
    log(json.dumps({'event': 'uptime.test_incident', 'steps': steps}))
    return steps


def main(argv=None):
    parser = argparse.ArgumentParser(description='Rora uptime checker')
    parser.add_argument('--test-incident', action='store_true')
    args = parser.parse_args(argv)
    secrets = load_secrets()
    try:
        if args.test_incident:
            test_incident(secrets)
        else:
            run_once(secrets)
    except RuntimeError as exc:
        print(json.dumps({'event': 'uptime.failed', 'code': str(exc)}), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    os.umask(0o077)
    sys.exit(main())
