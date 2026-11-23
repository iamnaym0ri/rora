"""The uptime checker's own logic, with a fake database, a fake sender and fake checks (no network, no docker).

    python3 infra/vps/test_uptime_check.py

The database half (incidents, owed alerts, grants) is proven on PostgreSQL in backend-logic/tests/uptime2219z.pgproof.mjs.
"""
import datetime, importlib.util, json, pathlib, unittest

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('uptime', HERE / 'uptime-check.py')
uptime = importlib.util.module_from_spec(spec); spec.loader.exec_module(uptime)
UTC = datetime.timezone.utc
SECRETS = {'RESEND_API_KEY': 're_secret_never_logged', 'EMAIL_FROM_ADDRESS': 'Rora <ops@example.test>',
           'ALERT_TO': 'operator@example.test', 'PRIV_PORTAL_TOKEN': 'concealedPortalToken123'}


class FakeDb:
    """Answers the checker's SQL the way migration 68 does, for the statements it sends."""
    def __init__(self, transitions=None, due=None):
        self.statements, self.transitions, self.due, self.marked = [], list(transitions or []), list(due or []), []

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
        summary = uptime.run_once(SECRETS, now=datetime.datetime(2026, 11, 23, 20, 30, 12, tzinfo=UTC), db=db, check=checks, send=send, log=logs.append)
        self.assertEqual(db.statements[0].count('uptime_record_check_v1'), 4, 'one statement, four checks')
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
                        send=lambda *a: (True, 'x'), log=lambda *_: None)
        self.assertTrue(any('uptime_prune_v1' in s for s in db.statements))


if __name__ == '__main__':
    unittest.main(verbosity=1)
