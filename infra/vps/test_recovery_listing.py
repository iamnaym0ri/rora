"""REFINEMENT #2752: the recovery job publishes its point listing (times and counts only) for the automatic deletion
verification. Runs the real offhost_listing / publish_listing with a fake command runner (no rclone, no docker).

    python3 -I infra/vps/test_recovery_listing.py
"""
import datetime, importlib.util, json, logging, pathlib, unittest

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('recovery', HERE / 'recovery-backup.py')
recovery = importlib.util.module_from_spec(spec); spec.loader.exec_module(recovery)
logging.getLogger().setLevel(logging.CRITICAL + 1)
UTC = datetime.timezone.utc
NOW = datetime.datetime(2026, 11, 24, 4, 17, 37, 183983, tzinfo=UTC)
CONFIG = {'staging': '/tmp/none', 'offhost': {'rcloneRemote': 'r2:rora-recovery', 'verify': 'download'}}
STATUS = {'state': 'succeeded', 'review': {'required': False},
          'retention': {'points': 7, 'oldestPointAt': '2026-11-18T04:15:51+00:00', 'newestPointAt': '2026-11-24T04:16:58+00:00'}}

class Runner:
    def __init__(self, lsjson=None, fail=()):
        self.calls, self.lsjson, self.fail = [], lsjson or [], set(fail)
    def __call__(self, args, timeout=None):
        self.calls.append(args)
        kind = 'lsjson' if 'lsjson' in args else 'psql' if 'psql' in args else 'other'
        if kind in self.fail: raise RuntimeError('provider said: secret text')
        return json.dumps(self.lsjson).encode() if kind == 'lsjson' else b''

def names(*stamps):
    return [{'Name': f'rora-recovery-{s}.cms', 'Size': 1} for s in stamps] + [{'Name': 'unrelated.txt', 'Size': 1}]

class ListingTest(unittest.TestCase):
    def test_offhost_listing_counts_points_and_finds_the_oldest(self):
        out = recovery.offhost_listing(CONFIG, Runner(names('20261124T041658Z', '20261118T041551Z')))
        self.assertEqual(out, {'state': 'listed', 'objects': 2, 'oldestAt': '2026-11-18T04:15:51+00:00'})

    def test_unreadable_offhost_listing_is_reported_not_raised(self):
        self.assertEqual(recovery.offhost_listing(CONFIG, Runner(fail=['lsjson'])), {'state': 'unreadable'})
        self.assertEqual(recovery.offhost_listing({**CONFIG, 'offhost': {'rcloneRemote': 'bad remote'}}, Runner()), {'state': 'unreadable'})
        self.assertEqual(recovery.offhost_listing({'staging': '/tmp/none'}, Runner()), {'state': 'not_configured'})

    def test_publish_writes_one_upsert_with_times_only(self):
        runner = Runner(names('20261118T041551Z'))
        out = recovery.publish_listing(CONFIG, STATUS, NOW, runner)
        self.assertEqual(out, {'state': 'published', 'offhost': 'listed'})
        sql = runner.calls[-1][-1]
        self.assertIn("VALUES(1,'2026-11-24T04:17:37.183983+00:00'::timestamptz,7,'2026-11-18T04:15:51+00:00'::timestamptz,"
                      "'2026-11-24T04:16:58+00:00'::timestamptz,'listed',1,'2026-11-18T04:15:51+00:00'::timestamptz,false)", sql)
        self.assertIn('ON CONFLICT(id) DO UPDATE', sql)
        self.assertNotIn('rora-recovery-', sql)  # no file names
        self.assertEqual(runner.calls[-1][:3], ['docker', 'exec', 'supabase-db'])

    def test_unreadable_offhost_is_published_as_unreadable(self):
        runner = Runner(fail=['lsjson'])
        self.assertEqual(recovery.publish_listing(CONFIG, STATUS, NOW, runner), {'state': 'published', 'offhost': 'unreadable'})
        self.assertIn(",'unreadable',NULL,NULL,false)", runner.calls[-1][-1])

    def test_no_local_retention_result_publishes_nothing(self):
        runner = Runner()
        self.assertEqual(recovery.publish_listing(CONFIG, {**STATUS, 'retention': {'error': 'x'}}, NOW, runner), {'state': 'skipped'})
        self.assertEqual(runner.calls, [])

    def test_a_failed_publish_never_fails_the_run_and_carries_no_provider_text(self):
        out = recovery.publish_listing(CONFIG, STATUS, NOW, Runner(fail=['psql']))
        self.assertEqual(out, {'state': 'failed', 'errorCode': 'recovery_operation_failed'})

    def test_record_run_publishes_only_when_asked(self):
        seen = []
        status = recovery.record_run(None, clock=lambda: NOW, publish=lambda c, s, n: seen.append(n) or {'state': 'skipped'})
        self.assertEqual(status['listing'], {'state': 'skipped'}); self.assertEqual(seen, [NOW])
        self.assertNotIn('listing', recovery.record_run(None, clock=lambda: NOW))

if __name__ == '__main__':
    unittest.main()
