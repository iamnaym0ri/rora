"""The uptime checker's own logic, with a fake database, a fake sender and fake checks (no network, no docker).

    python3 infra/vps/test_uptime_check.py

The database half (incidents, owed alerts, grants) is proven on PostgreSQL in backend-logic/tests/uptime2219z.pgproof.mjs.
"""
import datetime, importlib.util, json, pathlib, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('uptime', HERE / 'uptime-check.py')
uptime = importlib.util.module_from_spec(spec); spec.loader.exec_module(uptime)
UTC = datetime.timezone.utc
SECRETS = {'RESEND_API_KEY': 're_secret_never_logged', 'EMAIL_FROM_ADDRESS': 'Rora <ops@example.test>',
           'ALERT_TO': 'operator@example.test', 'PRIV_PORTAL_TOKEN': 'concealedPortalToken123'}


class FakeDb:
    """Answers the checker's SQL the way migration 68 does, for the statements it sends."""
    def __init__(self, transitions=None, due=None, backlog_age=0):
        self.statements, self.transitions, self.due, self.marked = [], list(transitions or []), list(due or []), []
        self.backlog_age = backlog_age

    def __call__(self, sql):
        self.statements.append(sql)
        if 'uptime_record_check_v1' in sql:
            return [json.dumps(self.transitions.pop(0) if self.transitions else {'recorded': True, 'transition': None, 'incidentId': None})
                    for _ in range(sql.count('uptime_record_check_v1'))]
        if 'uptime_alerts_due_v1' in sql:
            rows, self.due = [json.dumps(a) for a in self.due], []
            return rows
        if 'uptime_mark_alert_v1' in sql:
            self.marked.append(sql)
            return ['t']
        if 'uptime_prune_v1' in sql:
            return ['0']
        if sql == uptime.BACKLOG_SQL:
            if isinstance(self.backlog_age, Exception):
                raise self.backlog_age
            return [str(self.backlog_age)]
        raise AssertionError(sql)


class Classify(unittest.TestCase):
    def test_health_needs_200_and_status_ok(self):
        self.assertEqual(uptime.classify('health', 200, {}, b'{"status":"ok","checks":{}}'), (True, None))
        self.assertEqual(uptime.classify('health', 503, {}, b'{"status":"degraded"}'), (False, 'http_503'))
        self.assertEqual(uptime.classify('health', 200, {}, b'{"status":"degraded"}'), (False, 'status_not_ok'))
        self.assertEqual(uptime.classify('health', 200, {}, b'<html>'), (False, 'bad_body'))

    def test_a_cloudflare_challenge_is_its_own_code(self):
        self.assertEqual(uptime.classify('health', 403, {'CF-Mitigated': 'challenge'}, b'<html>'), (False, 'edge_challenge'))
        self.assertEqual(uptime.classify('html', 403, {}, b''), (False, 'http_403'))

    def test_html_needs_its_marker(self):
        self.assertEqual(uptime.classify('html', 200, {}, b'<!doctype html><html lang="en">', '<html'), (True, None))
        self.assertEqual(uptime.classify('html', 200, {}, b'<html><base data-portal-base="true">', 'data-portal-base'), (True, None))
        self.assertEqual(uptime.classify('html', 200, {}, b'<html>Not Found', 'data-portal-base'), (False, 'bad_body'))

    def test_transport_errors_become_constant_codes(self):
        self.assertEqual(uptime.error_code_for(TimeoutError('timed out')), 'timeout')
        self.assertEqual(uptime.error_code_for(ConnectionRefusedError(111, 'Connection refused')), 'connect_failed')
        self.assertEqual(uptime.error_code_for(OSError('[SSL: CERTIFICATE_VERIFY_FAILED]')), 'tls_error')


class Sql(unittest.TestCase):
    def test_record_sql_quotes_only_validated_values(self):
        at = datetime.datetime(2026, 11, 23, 20, 30, tzinfo=UTC)
        sql = uptime.record_sql({'target': 'api', 'ok': False, 'http_status': 503, 'latency_ms': 120, 'error_code': 'http_503'}, at)
        self.assertEqual(sql, "SELECT public.uptime_record_check_v1('api', '2026-11-23T20:30:00.000+00:00'::timestamptz, false, 503, 120, 'http_503', false)::text;")
        ok = uptime.record_sql({'target': 'app', 'ok': True, 'http_status': 200, 'latency_ms': 80, 'error_code': None}, at, is_test=True)
        self.assertIn("true, 200, 80, NULL, true)", ok)
        for bad in ({'target': "api'; DROP TABLE x; --"}, {'error_code': "x'"}, {'http_status': '503'}):
            row = {'target': 'api', 'ok': False, 'http_status': 503, 'latency_ms': 1, 'error_code': 'http_503', **bad}
            with self.assertRaises(ValueError):
                uptime.record_sql(row, at)
        with self.assertRaises(ValueError):
            uptime.record_sql({'target': 'api', 'ok': True, 'http_status': 200, 'latency_ms': 1, 'error_code': None}, datetime.datetime(2026, 1, 1))


class Targets(unittest.TestCase):
    def test_four_targets_with_the_token_three_without(self):
        self.assertEqual([t['key'] for t in uptime.targets(SECRETS)], ['api', 'app', 'site', 'admin'])
        self.assertEqual([t['key'] for t in uptime.targets({})], ['api', 'app', 'site'])
        self.assertEqual([t['key'] for t in uptime.targets({'PRIV_PORTAL_TOKEN': 'bad token/../'})], ['api', 'app', 'site'])


class Email(unittest.TestCase):
    ALERT = {'id': 7, 'kind': 'open', 'target': 'admin', 'is_test': False, 'started_at': '2026-11-23T20:01:00+00:00',
             'opened_at': '2026-11-23T20:02:00+00:00', 'closed_at': None, 'first_error': 'http_502', 'last_error': 'timeout',
             'failed_checks': 2, 'open_alert_sent': False}

    def test_down_email_names_a_label_and_codes_never_a_secret_or_url(self):
        subject, text = uptime.build_email(self.ALERT)
        self.assertEqual(subject, 'Rora is DOWN: Admin portal (served by the API)')
        self.assertIn('http_502', text); self.assertIn('20:02:00 UTC', text)
        self.assertIn('If both are down at once, no alert is sent.', text)
        for secret in SECRETS.values():
            self.assertNotIn(secret, subject + text)
        self.assertNotIn('/p/', text)

    def test_back_up_email_and_the_missed_down_email(self):
        subject, text = uptime.build_email({**self.ALERT, 'kind': 'close', 'target': 'api', 'closed_at': '2026-11-23T20:06:00+00:00', 'failed_checks': 5})
        self.assertEqual(subject, 'Rora is back UP: API (api.rorasocial.com/health) (down about 5 min)')
        self.assertIn('could not be sent at the time', text)

    def test_a_test_alert_is_marked_test(self):
        subject, text = uptime.build_email({**self.ALERT, 'target': 'test-dryrun', 'is_test': True})
        self.assertTrue(subject.startswith('[TEST] '))
        self.assertTrue(text.startswith('THIS IS A TEST ALERT'))

    def test_no_route_no_send(self):
        self.assertEqual(uptime.send_email({}, 's', 't'), (False, 'alert_route_missing'))


class Run(unittest.TestCase):
    def test_a_run_records_every_target_then_sends_and_marks_each_owed_alert(self):
        due = [{**Email.ALERT, 'target': 'api'}]
        db = FakeDb(transitions=[{'recorded': True, 'transition': 'opened', 'incidentId': 7}], due=due)
        checks = lambda t: {'target': t['key'], 'ok': t['key'] != 'api', 'http_status': 503 if t['key'] == 'api' else 200,
                            'latency_ms': 50, 'error_code': 'http_503' if t['key'] == 'api' else None}
        mails, logs = [], []
        send = lambda secrets, subject, text: (mails.append(subject) or True, 'resend_200')
        recovery = lambda: {'target': 'recovery', 'ok': True, 'http_status': None, 'latency_ms': 0, 'error_code': None}
        summary = uptime.run_once(SECRETS, now=datetime.datetime(2026, 11, 23, 20, 30, 12, tzinfo=UTC), db=db, check=checks, send=send,
                                  log=logs.append, recovery=recovery)
        self.assertEqual(db.statements[0], uptime.BACKLOG_SQL, 'the media queue is read first')
        self.assertEqual(db.statements[1].count('uptime_record_check_v1'), 6, 'one statement, six checks')
        self.assertIn("'media-queue'", db.statements[1])
        self.assertIn("'recovery'", db.statements[1])
        self.assertEqual(summary['transitions'], [{'t': 'api', 'x': 'opened', 'id': 7}])
        self.assertEqual(mails, ['Rora is DOWN: API (api.rorasocial.com/health)'])
        self.assertEqual(db.marked, ["SELECT public.uptime_mark_alert_v1(7, 'open', true);"])
        self.assertFalse(any('uptime_prune_v1' in s for s in db.statements), 'prune runs at minute 7 only')
        joined = ''.join(logs)
        for secret in SECRETS.values():
            self.assertNotIn(secret, joined)

    def test_a_failed_send_is_counted_not_marked_sent(self):
        db = FakeDb(due=[Email.ALERT])
        uptime.deliver_alerts(SECRETS, db=db, send=lambda *a: (False, 'resend_500'), log=lambda *_: None)
        self.assertEqual(db.marked, ["SELECT public.uptime_mark_alert_v1(7, 'open', false);"])

    def test_prune_once_an_hour(self):
        db = FakeDb()
        uptime.run_once(SECRETS, now=datetime.datetime(2026, 11, 23, 21, 7, 0, tzinfo=UTC), db=db,
                        check=lambda t: {'target': t['key'], 'ok': True, 'http_status': 200, 'latency_ms': 1, 'error_code': None},
                        send=lambda *a: (True, 'x'), log=lambda *_: None, recovery=lambda: uptime.check_recovery('/nonexistent/status.json'))
        self.assertTrue(any('uptime_prune_v1' in s for s in db.statements))




class MediaQueue(unittest.TestCase):
    """#2729: work waiting for the sleeping embed worker, not its heartbeat."""
    def test_passes_up_to_ten_minutes_then_fails_backlog_stale(self):
        for age, ok in ((0, True), (600, True), (601, False), (7200, False)):
            result = uptime.check_backlog(FakeDb(backlog_age=age))
            self.assertEqual((result['target'], result['ok'], result['error_code'], result['http_status']),
                             ('media-queue', ok, None if ok else 'backlog_stale', None), age)
            self.assertEqual(set(result), {'target', 'ok', 'http_status', 'latency_ms', 'error_code'})

    def test_an_unreadable_queue_fails_with_a_constant_code(self):
        self.assertEqual(uptime.check_backlog(FakeDb(backlog_age=RuntimeError('database_unreachable')))['error_code'], 'database_unreachable')
        self.assertEqual(uptime.check_backlog(FakeDb(backlog_age=ValueError('anything else')))['error_code'], 'database_error')
        self.assertFalse(uptime.check_backlog(FakeDb(backlog_age=RuntimeError('database_error')))['ok'])

    def test_the_query_reads_both_queues_by_due_time_and_writes_nothing(self):
        sql = uptime.BACKLOG_SQL
        for part in ("moderation_media_jobs WHERE status = 'pending'", "coalesce(available_at, created_at)",
                     "moderation_media_jobs WHERE status = 'claimed'", "coalesce(claimed_at, updated_at)",
                     "verse_embedding_jobs WHERE status = 'pending'", "verse_embedding_jobs WHERE status = 'locked'",
                     "coalesce(locked_at, updated_at)", "greatest(0,"):
            self.assertIn(part, sql)
        for verb in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'ALTER', 'DROP'):
            self.assertNotRegex(sql.upper(), rf'\b{verb}\b')
        self.assertRegex(uptime.BACKLOG_TARGET['key'], uptime.TARGET_RE)
        self.assertIn('media-queue', uptime.LABELS)

    def test_a_stale_backlog_is_recorded_as_a_failed_check(self):
        db = FakeDb(backlog_age=1800)
        summary = uptime.run_once(SECRETS, now=datetime.datetime(2026, 11, 24, 3, 30, 0, tzinfo=UTC), db=db,
                                  check=lambda t: {'target': t['key'], 'ok': True, 'http_status': 200, 'latency_ms': 1, 'error_code': None},
                                  send=lambda *a: (True, 'x'), log=lambda *_: None)
        self.assertIn({'t': 'media-queue', 'ok': False, 's': None, 'ms': summary['checks'][-1]['ms'], 'e': 'backlog_stale'}, summary['checks'])
        self.assertIn("'media-queue'", db.statements[1])
        self.assertIn("'backlog_stale'", db.statements[1])


class Recovery(unittest.TestCase):
    """#2989: a failed or missing nightly point reaches the owner through the uptime incident email."""
    NOW = datetime.datetime(2026, 12, 7, 12, 0, 0, tzinfo=UTC)
    GOOD = {'state': 'succeeded', 'completedAt': '2026-12-07T04:46:30.884338+00:00', 'point': 'rora-recovery-20261207T044558Z.cms',
            'offhost': {'state': 'copied', 'lastCopiedAt': '2026-12-07T04:49:08.699147+00:00', 'verified': 'download'},
            'retention': {'points': 1}, 'review': {'required': False, 'reasons': []}}
    # The new host's first night, 7 Dec 04:17Z (#2986), as the job wrote it.
    FAILED = {'state': 'failed', 'failedAt': '2026-12-07T04:17:11.404364+00:00', 'lastSucceededAt': None, 'errorType': 'OSError',
              'errorCode': 'recovery_operation_failed', 'offhost': {'state': 'no_new_point', 'lastCopiedAt': None},
              'retention': {'error': 'recovery_operation_failed'},
              'review': {'required': True, 'escalated': True, 'reasons': ['backup_failed', 'retention_not_applied', 'no_offhost_copy']}}

    def check(self, status, now=None, raw=None):
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / 'status.json'
            if status is not None or raw is not None:
                path.write_text(raw if raw is not None else json.dumps(status))
            return uptime.check_recovery(str(path), now=now or self.NOW)

    def test_a_fresh_good_point_passes(self):
        result = self.check(self.GOOD)
        self.assertEqual((result['target'], result['ok'], result['error_code'], result['http_status']), ('recovery', True, None, None))

    def test_the_first_night_failure_fails_backup_failed(self):
        self.assertEqual(self.check(self.FAILED)['error_code'], 'backup_failed')

    def test_no_good_point_within_26_hours_fails_point_stale(self):
        self.assertIsNone(self.check(self.GOOD, now=datetime.datetime(2026, 12, 8, 6, 46, 0, tzinfo=UTC))['error_code'])
        self.assertEqual(self.check(self.GOOD, now=datetime.datetime(2026, 12, 8, 6, 47, 0, tzinfo=UTC))['error_code'], 'point_stale')

    def test_offsite_copy_failed_or_stale(self):
        failed = {**self.GOOD, 'offhost': {'state': 'failed', 'errorCode': 'offhost_copy_failed', 'lastCopiedAt': '2026-12-06T04:18:00+00:00'}}
        self.assertEqual(self.check(failed)['error_code'], 'offhost_copy_failed')
        stale = {**self.GOOD, 'offhost': {**self.GOOD['offhost'], 'lastCopiedAt': '2026-12-05T04:18:00+00:00'}}
        self.assertEqual(self.check(stale)['error_code'], 'offhost_stale')
        no_offhost = {k: v for k, v in self.GOOD.items() if k != 'offhost'}
        self.assertTrue(self.check(no_offhost)['ok'], 'a job without an off-site destination is judged on its local point')

    def test_review_required_fails(self):
        review = {**self.GOOD, 'review': {'required': True, 'reasons': ['unrecognized_files_in_destination']}}
        self.assertEqual(self.check(review)['error_code'], 'review_required')

    def test_missing_or_unreadable_status(self):
        self.assertEqual(self.check(None)['error_code'], 'recovery_status_missing')
        self.assertEqual(self.check(None, raw='{not json')['error_code'], 'recovery_status_unreadable')
        self.assertEqual(self.check(None, raw='[]')['error_code'], 'recovery_status_unreadable')

    def test_a_failed_point_is_recorded_and_its_incident_email_names_only_codes(self):
        db = FakeDb(transitions=[{}, {}, {}, {}, {}, {'recorded': True, 'transition': 'opened', 'incidentId': 9}],
                    due=[{**Email.ALERT, 'id': 9, 'target': 'recovery', 'first_error': 'backup_failed', 'last_error': 'backup_failed'}])
        mails = []
        summary = uptime.run_once(SECRETS, now=self.NOW, db=db, send=lambda s, subject, text: (mails.append((subject, text)) or True, 'resend_200'),
                                  check=lambda t: {'target': t['key'], 'ok': True, 'http_status': 200, 'latency_ms': 1, 'error_code': None},
                                  log=lambda *_: None, recovery=lambda: self.check(self.FAILED))
        self.assertIn({'t': 'recovery', 'ok': False, 's': None, 'ms': summary['checks'][-1]['ms'], 'e': 'backup_failed'}, summary['checks'])
        self.assertIn("'backup_failed'", db.statements[1])
        self.assertEqual(summary['transitions'], [{'t': 'recovery', 'x': 'opened', 'id': 9}])
        subject, text = mails[0]
        self.assertEqual(subject, 'Rora is DOWN: Nightly backup (recovery point)')
        self.assertIn('error backup_failed', text)
        self.assertNotIn('rora-recovery-', text)

    def test_the_unit_can_read_the_status_file(self):
        unit = (HERE / 'rora-uptime.service').read_text()
        self.assertIn('User=root', unit)  # the status file is root-only (0700 directory)
        self.assertNotIn('InaccessiblePaths', unit)


if __name__ == '__main__':
    unittest.main(verbosity=1)
