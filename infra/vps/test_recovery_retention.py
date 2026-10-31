"""Retention and review of recovery points under a controlled clock.

Runs the real record_run / retain / expire / review and the real destination checks; only the
point-making attempt is replaced (it writes a point file the way a sealed backup does, or fails).
Same-host mode requires a root-owned destination, so run as root or in a user namespace:

    unshare -r python3 infra/vps/test_recovery_retention.py
"""
import datetime, importlib.util, json, os, pathlib, tempfile, unittest, fcntl, logging

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('recovery', HERE / 'recovery-backup.py')
recovery = importlib.util.module_from_spec(spec); spec.loader.exec_module(recovery)
logging.getLogger().setLevel(logging.CRITICAL + 1)
UTC = datetime.timezone.utc
KEEP = 7

def day(n, hour=4, minute=16):
    return datetime.datetime(2026, 10, 1, hour, minute, tzinfo=UTC) + datetime.timedelta(days=n - 1)

def count_rule(destination, keep):
    # The rule before 2026-09-14 (commit 859c2219), for contrast: the newest `keep` names, removed
    # only after a successful point.
    points = sorted(pathlib.Path(destination).glob('rora-recovery-*.cms'), reverse=True)
    for item in points[keep:]: item.unlink()

class Host:
    def __init__(self, root, **overrides):
        self.dest = root / 'backups'; self.staging = root / 'staging'; self.now = day(1)
        self.config = {'approved': True, 'keyRecoveryTested': True, 'destinationMode': 'same_host', 'destination': str(self.dest),
                       'staging': str(self.staging), 'statusFile': str(root / 'status.json'), 'keepDaily': KEEP, **overrides}
        self.status_file = root / 'status.json'

    def clock(self):
        return self.now

    def succeed(self, config, clock):
        recovery.checked_destination(config)  # as backup() does first; it creates a same-host destination
        stamp = clock().strftime('%Y%m%dT%H%M%SZ')
        (self.dest / f'rora-recovery-{stamp}.cms').write_bytes(b'sealed synthetic point')
        return {'state': 'succeeded', 'completedAt': clock().isoformat(), 'point': f'rora-recovery-{stamp}.cms'}

    def fail(self, config, clock):
        recovery.checked_destination(config)
        raise RuntimeError('storage_changed_during_recovery_point_retry')

    def run(self, at, ok=True):
        self.now = at
        return recovery.record_run(self.config, clock=self.clock, attempt=self.succeed if ok else self.fail)

    def points(self):
        return sorted(datetime.datetime.strptime(p.name[14:30], '%Y%m%dT%H%M%SZ').replace(tzinfo=UTC) for p in self.dest.glob('rora-recovery-*.cms') if recovery.POINT_NAME.fullmatch(p.name))

class RetentionTest(unittest.TestCase):
    def setUp(self):
        self.assertEqual(os.getuid(), 0, 'run as root or under `unshare -r` (same-host mode requires a root-owned destination)')
        self.tmp = tempfile.TemporaryDirectory(); self.root = pathlib.Path(self.tmp.name)
        self.host = Host(self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def assertInvariants(self, status):
        points = self.host.points(); now = self.host.now
        first_day = now.date() - datetime.timedelta(days=KEEP - 1)
        self.assertLessEqual(len(points), KEEP)
        self.assertEqual(len({p.date() for p in points}), len(points), 'at most one point per UTC day')
        for p in points[:-1]:
            self.assertGreaterEqual(p.date(), first_day, 'only the newest point may be older than the window')
            self.assertLess(now - p, datetime.timedelta(days=KEEP), 'every other point is under seven days old when retention runs')
        self.assertEqual(status['retention']['points'], len(points))

    def test_normal_daily_runs_keep_one_point_for_each_of_the_last_seven_days(self):
        for n in range(1, 13):
            status = self.host.run(day(n)); self.assertInvariants(status)
            self.assertFalse(status['review']['required'])
        self.assertEqual([p.date() for p in self.host.points()], [day(n).date() for n in range(6, 13)])
        self.assertEqual(status['retention']['windowStartsAt'], '2026-10-06T00:00:00+00:00')

    def test_several_runs_on_one_day_keep_that_days_newest_point(self):
        for at in (day(1), day(1, 11, 0), day(1, 23, 50)):
            status = self.host.run(at); self.assertInvariants(status)
        self.assertEqual(self.host.points(), [day(1, 23, 50)])
        self.assertEqual(status['retention']['removed'], 1)
        # Contrast: the count rule kept all three, spending three of the seven places on one day.
        other = Host(self.root / 'contrast'); other.dest.mkdir(mode=0o700, parents=True)
        for at in (day(1), day(1, 11, 0), day(1, 23, 50)): other.now = at; other.succeed(other.config, other.clock); count_rule(other.dest, KEEP)
        self.assertEqual(len(other.points()), 3)

    def test_skipped_days_do_not_extend_retention(self):
        for n in range(1, 6): self.host.run(day(n))
        status = self.host.run(day(11))  # no run on days 6-10
        self.assertInvariants(status)
        self.assertEqual(self.host.points(), [day(5), day(11)])
        self.assertEqual(status['retention']['removed'], 4)
        # Contrast: the count rule kept days 1-5 and 11; the oldest was ten days old after the run.
        other = Host(self.root / 'contrast'); other.dest.mkdir(mode=0o700, parents=True)
        for n in (1, 2, 3, 4, 5, 11): other.now = day(n); other.succeed(other.config, other.clock); count_rule(other.dest, KEEP)
        self.assertEqual(day(11) - other.points()[0], datetime.timedelta(days=10))

    def test_repeated_failures_keep_only_the_last_usable_point_past_the_window_then_the_next_success_removes_it(self):
        for n in range(1, 8): self.host.run(day(n))
        status = self.host.run(day(8), ok=False)
        self.assertInvariants(status)
        self.assertEqual((status['state'], status['review']['required'], status['review']['escalated']), ('failed', True, False))
        self.assertEqual(status['review']['reasons'], ['backup_failed'])
        self.assertEqual(status['firstFailedAt'], day(8).isoformat()); self.assertEqual(status['lastSucceededAt'], day(7).isoformat())
        status = self.host.run(day(9), ok=False)
        self.assertTrue(status['review']['escalated']); self.assertIn('newest_point_older_than_a_day', status['review']['reasons'])
        self.assertEqual((status['review']['since'], status['review']['escalatedSince']), (day(8).isoformat(), day(9).isoformat()))
        self.assertEqual(status['firstFailedAt'], day(8).isoformat())
        for n in range(10, 14):
            status = self.host.run(day(n), ok=False); self.assertInvariants(status)
        self.assertEqual(self.host.points(), [day(7)])  # older points left on schedule during the failures
        self.assertFalse(status['retention']['lastUsablePointPastWindow'])
        for n in range(14, 21):
            status = self.host.run(day(n), ok=False); self.assertInvariants(status)
            self.assertEqual(self.host.points(), [day(7)], 'the last usable point is never removed while nothing newer exists')
            self.assertTrue(status['retention']['lastUsablePointPastWindow'])
            self.assertIn('last_usable_point_kept_past_retention_window', status['review']['reasons'])
        self.assertEqual(status['review']['since'], day(8).isoformat())
        status = self.host.run(day(21))
        self.assertInvariants(status)
        self.assertEqual(self.host.points(), [day(21)])
        self.assertEqual(status['retention']['removed'], 1)
        self.assertEqual(status['review'], {'required': False, 'escalated': False, 'reasons': [],
                                            'lastIncident': {'since': day(8).isoformat(), 'closedAt': day(21).isoformat(), 'reasons': ['backup_failed', 'newest_point_older_than_a_day', 'last_usable_point_kept_past_retention_window'], 'escalated': True}})
        status = self.host.run(day(22))
        self.assertEqual(status['review']['lastIncident']['closedAt'], day(21).isoformat())
        # Contrast: the count rule removed nothing during the failures, and after the next success
        # still kept points from days 2-7, the oldest nineteen days old.
        other = Host(self.root / 'contrast'); other.dest.mkdir(mode=0o700, parents=True)
        for n in (*range(1, 8), 21): other.now = day(n); other.succeed(other.config, other.clock); count_rule(other.dest, KEEP)
        self.assertEqual(len(other.points()), 7); self.assertEqual(day(21) - other.points()[0], datetime.timedelta(days=19))

    def test_a_failure_never_removes_points_for_an_unapproved_or_unsafe_destination(self):
        for n in range(1, 4): self.host.run(day(n))
        self.host.config['approved'] = False
        status = self.host.run(day(30), ok=False)
        self.assertEqual(len(self.host.points()), 3)
        self.assertEqual(status['retention'], {'error': 'destination_retention_and_key_approval_required'})
        self.assertTrue(status['review']['escalated']); self.assertIn('retention_not_applied', status['review']['reasons'])
        self.host.config['approved'] = True
        os.chmod(self.host.dest, 0o755)
        status = self.host.run(day(30), ok=False)
        self.assertEqual((len(self.host.points()), status['retention']), (3, {'error': 'same_host_destination_must_be_root_0700'}))

    def test_links_foreign_names_and_pending_files_are_never_removed(self):
        for n in range(1, 3): self.host.run(day(n))
        outside = self.root / 'outside.cms'; outside.write_bytes(b'not a point')
        link = self.host.dest / 'rora-recovery-20260901T000000Z.cms'; link.symlink_to(outside)
        status = self.host.run(day(20))
        self.assertEqual(status['retention'], {'error': 'unsafe_recovery_point'}); self.assertTrue(link.is_symlink()); self.assertTrue(outside.exists())
        link.unlink()
        foreign = self.host.dest / 'rora-recovery-20250100.cms'; foreign.write_bytes(b'x')
        pending = self.host.dest / 'rora-recovery-20260901T000000Z.partial'; pending.write_bytes(b'x')
        status = self.host.run(day(21))
        self.assertTrue(foreign.exists()); self.assertTrue(pending.exists())
        self.assertEqual(status['retention']['unrecognized'], 1); self.assertIn('unrecognized_files_in_destination', status['review']['reasons'])

    def test_retention_waits_for_a_run_holding_the_lock(self):
        for n in range(1, 3): self.host.run(day(n))
        self.host.staging.mkdir(exist_ok=True)
        with open(self.host.staging / 'lock', 'w') as held:
            fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
            status = self.host.run(day(20))
        self.assertEqual(status['retention'], {'skipped': 'run_in_progress'}); self.assertEqual(len(self.host.points()), 3)

    def test_no_usable_point_and_future_dated_points_escalate(self):
        status = self.host.run(day(1), ok=False)
        self.assertEqual(status['retention']['points'], 0)
        self.assertEqual(status['review']['reasons'], ['backup_failed', 'no_usable_recovery_point']); self.assertTrue(status['review']['escalated'])
        self.host.run(day(9))
        status = self.host.run(day(5), ok=False)  # the clock went back four days
        self.assertIn('point_dated_in_the_future', status['review']['reasons']); self.assertEqual(self.host.points(), [day(9)])

    def test_status_file_and_journal_priority(self):
        self.host.run(day(1)); self.host.run(day(3), ok=False)
        written = json.loads(self.host.status_file.read_text())
        self.assertEqual(written['errorCode'], 'storage_changed_during_recovery_point_retry')
        self.assertEqual(set(written), {'state', 'firstFailedAt', 'failedAt', 'lastSucceededAt', 'errorType', 'errorCode', 'retention', 'review'})
        formatter = recovery.JournalPriority('%(levelname)s recovery %(message)s')
        line = lambda level: formatter.format(logging.LogRecord('r', level, __file__, 1, 'recovery review escalated: backup_failed', None, None))
        self.assertEqual((line(logging.CRITICAL)[:3], line(logging.ERROR)[:3], line(logging.INFO)[:3]), ('<2>', '<3>', '<6>'))

class FakeRclone:
    """A write-once remote (PS-OPS-INFRA-036): copyto to 'remote:path/name' stores bytes and refuses to change
    an existing object (--immutable); copyto from the remote reads them back; lsjson lists one object."""
    def __init__(self, root):
        self.root = root / 'remote'; self.root.mkdir(); self.calls = []; self.fail = None; self.corrupt = False
    def path(self, target):
        remote, rest = target.split(':', 1)
        return self.root / remote / rest
    def __call__(self, args, timeout=None):
        self.calls.append(args)
        assert args[0] == 'rclone' and '--config' in args and '--cache-dir' in args
        op = args[args.index('--low-level-retries') + 2]
        if self.fail == op: raise RuntimeError('rclone exited 1: provider text with "quotes"')
        if op == 'copyto':
            rest = args[args.index('copyto') + 1:]
            immutable = rest[0] == '--immutable'
            src, dst = rest[1:] if immutable else rest
            if ':' in dst and not dst.startswith('/'):
                target = self.path(dst); data = pathlib.Path(src).read_bytes()
                if target.exists() and target.read_bytes() != data: raise RuntimeError('immutable object differs')
                target.parent.mkdir(parents=True, exist_ok=True); target.write_bytes(data + (b'!' if self.corrupt else b''))
            else:
                pathlib.Path(dst).write_bytes(self.path(src).read_bytes())
            return b''
        if op == 'lsjson':
            target = self.path(args[-1])
            return json.dumps([{'Name': target.name, 'Size': target.stat().st_size}] if target.exists() else []).encode()
        raise AssertionError(op)

class OffhostTest(unittest.TestCase):
    def setUp(self):
        self.assertEqual(os.getuid(), 0, 'run as root or under `unshare -r`')
        self.tmp = tempfile.TemporaryDirectory(); self.root = pathlib.Path(self.tmp.name)
        self.host = Host(self.root, offhost={'rcloneRemote': 'rora-offsite:rora-recovery', 'rcloneConfig': str(self.root / 'rclone.conf')})
        self.remote = FakeRclone(self.root)
    def tearDown(self):
        self.tmp.cleanup()
    def run_at(self, at, ok=True):
        self.host.now = at
        offhost = lambda config, point, clock: recovery.offhost_copy(config, point, clock, runner=self.remote)
        return recovery.record_run(self.host.config, clock=self.host.clock, attempt=self.host.succeed if ok else self.host.fail, offhost=offhost)

    def test_each_new_point_is_copied_off_host_and_verified_by_reading_it_back(self):
        status = self.run_at(day(1))
        self.assertEqual(status['offhost']['state'], 'copied'); self.assertEqual(status['offhost']['verified'], 'download')
        name = status['point']
        self.assertEqual((self.remote.root / 'rora-offsite' / 'rora-recovery' / name).read_bytes(), b'sealed synthetic point')
        self.assertFalse(status['review']['required'])
        self.assertIn('--immutable', self.remote.calls[0])
        self.assertEqual(json.loads(self.host.status_file.read_text())['offhost']['lastCopiedPoint'], name)

    def test_list_verification_compares_the_size(self):
        self.host.config['offhost']['verify'] = 'list'
        status = self.run_at(day(1))
        self.assertEqual((status['offhost']['state'], status['offhost']['verified']), ('copied', 'list'))
        self.assertEqual(self.remote.calls[-1][-2], 'lsjson')

    def test_a_copy_that_reads_back_different_bytes_fails_and_opens_review(self):
        self.remote.corrupt = True
        status = self.run_at(day(1))
        self.assertEqual(status['offhost']['state'], 'failed'); self.assertEqual(status['offhost']['errorCode'], 'offhost_verification_failed')
        self.assertEqual(status['state'], 'succeeded', 'the local point still counts')
        self.assertEqual(status['review']['reasons'], ['offhost_copy_failed', 'no_offhost_copy'])

    def test_a_provider_error_is_a_constant_code_never_provider_text(self):
        self.remote.fail = 'copyto'
        status = self.run_at(day(1))
        self.assertEqual(status['offhost']['errorCode'], 'offhost_copy_failed')
        self.assertNotIn('quotes', self.host.status_file.read_text())

    def test_missed_copies_keep_the_last_good_copy_and_escalate_after_two_days(self):
        self.run_at(day(1))
        self.remote.fail = 'copyto'
        status = self.run_at(day(2))
        self.assertEqual(status['offhost']['lastCopiedAt'], day(1).isoformat())
        self.assertEqual(status['review']['reasons'], ['offhost_copy_failed']); self.assertFalse(status['review']['escalated'])
        status = self.run_at(day(2, 8, 0))  # 27h44m after the last copy
        self.assertIn('newest_offhost_copy_older_than_a_day', status['review']['reasons']); self.assertFalse(status['review']['escalated'])
        status = self.run_at(day(2, 17, 0))  # 36h44m
        self.assertTrue(status['review']['escalated'], 'only the off-host copy survives host loss')
        self.remote.fail = None
        status = self.run_at(day(4))
        self.assertFalse(status['review']['required']); self.assertEqual(status['review']['lastIncident']['escalated'], True)

    def test_a_failed_backup_copies_nothing_and_keeps_the_last_copy(self):
        self.run_at(day(1))
        status = self.run_at(day(1, 12, 0), ok=False)
        self.assertEqual(status['offhost']['state'], 'no_new_point'); self.assertEqual(status['offhost']['lastCopiedAt'], day(1).isoformat())
        self.assertEqual(len(self.remote.calls), 2)

    def test_an_invalid_remote_is_refused_before_any_call(self):
        for remote in ('', 'no-colon', '../x:y', 'r:../../etc', 'r:a b', 'r:$(x)'):
            self.host.config['offhost'] = {'rcloneRemote': remote}
            status = self.run_at(day(1))
            self.assertEqual(status['offhost']['errorCode'], 'offhost_remote_invalid', remote)
        self.assertEqual(self.remote.calls, [])

    def test_an_unconfigured_job_keeps_its_status_shape(self):
        host = Host(self.root / 'plain')
        status = recovery.record_run(host.config, clock=host.clock, attempt=host.succeed, offhost=lambda *a: self.fail('not called'))
        self.assertNotIn('offhost', status)

if __name__ == '__main__':
    unittest.main(verbosity=2)
