#!/usr/bin/env python3
"""rora-datahost first-point and the promote gate (#2989), against a fake ssh.  python3 infra/datahost/test_first_point.py"""
import json, os, pathlib, re, subprocess, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent
DRIVER = HERE / 'rora-datahost'
FAKE_SSH = """#!/usr/bin/env bash
cmd="${@: -1}"
printf '%s\\n' "$cmd" >> "$FAKE_LOG"
case "$cmd" in
  *"rora-host.sh point"*) [ -n "$FAKE_POINT" ] && printf '%s\\n' "$FAKE_POINT"; exit "${FAKE_POINT_RC:-0}" ;;
  *) echo '{"step":"other","ok":true}' ;;
esac
"""
GOOD = {'step': 'point', 'ok': True, 'point': 'rora-recovery-20261207T044558Z.cms', 'bytes': 388061441, 'objects': 790,
        'offhost': 'copied', 'verified': 'download', 'seconds': 84.66}


class FirstPoint(unittest.TestCase):
    def run_driver(self, point=None, rc=0):
        tmp = pathlib.Path(self.tmp.name)
        env = {**os.environ, 'PATH': f'{tmp / "bin"}:{os.environ["PATH"]}', 'RORA_DH_OUT': str(tmp / 'out'),
               'RORA_DH_KEY': str(tmp / 'no-key'), 'FAKE_LOG': str(tmp / 'ssh.log'),
               'FAKE_POINT': json.dumps(point) if point is not None else '', 'FAKE_POINT_RC': str(rc)}
        done = subprocess.run(['bash', str(DRIVER), 'first-point', '100.64.0.9'], env=env, capture_output=True, text=True, timeout=60)
        steps = [json.loads(line) for line in (tmp / 'out' / 'steps.jsonl').read_text().splitlines() if line.startswith('{')]
        return done.returncode, steps, (tmp / 'ssh.log').read_text().splitlines(), tmp / 'out' / 'receipt.json'

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        bin_dir = pathlib.Path(self.tmp.name) / 'bin'; bin_dir.mkdir()
        (bin_dir / 'ssh').write_text(FAKE_SSH); (bin_dir / 'ssh').chmod(0o755)

    def tearDown(self):
        self.tmp.cleanup()

    def test_a_good_point_is_recorded_and_the_run_is_done(self):
        code, steps, ssh, receipt = self.run_driver(GOOD)
        self.assertEqual(code, 0)
        self.assertEqual(ssh, ['sudo -n RORA_OPERATOR=ubuntu bash /opt/rora-install/datahost/host/rora-host.sh point'])
        first = [s for s in steps if s.get('driver') == 'first-point']
        self.assertEqual(first[0]['point'], GOOD['point'])
        self.assertEqual(steps[-1]['driver'], 'done')
        self.assertEqual(json.loads(receipt.read_text())['kind'], 'first-point')

    def test_a_failed_point_stops_the_run_without_a_rollback(self):
        code, steps, ssh, receipt = self.run_driver({'step': 'point', 'ok': False, 'point': None, 'offhost': None}, rc=1)
        self.assertEqual(code, 1)
        self.assertEqual(steps[-1], {**steps[-1], 'driver': 'failed', 'code': 'promoted_but_first_point_on_new_host_failed_fix_it_do_not_roll_back'})
        self.assertFalse(any(s.get('driver') == 'done' for s in steps))
        self.assertFalse(receipt.exists())
        self.assertEqual(len(ssh), 1)  # nothing else was sent to the host: no freeze, stop or rename

    def test_an_unreachable_host_is_a_failed_point(self):
        code, steps, _, _ = self.run_driver(None, rc=255)
        self.assertEqual((code, steps[-1]['driver']), (1, 'failed'))

    def test_ok_without_a_point_name_is_not_a_good_point(self):
        code, steps, _, _ = self.run_driver({'step': 'point', 'ok': True, 'point': ''})
        self.assertEqual((code, steps[-1]['driver']), (1, 'failed'))


class PromoteOrder(unittest.TestCase):
    def test_promote_requires_the_new_hosts_point_after_timers_on_and_before_done(self):
        text = DRIVER.read_text()
        block = re.search(r'\npromote\)\n(.*?)\n  ;;\n', text, re.S).group(1)
        lines = [line.strip() for line in block.splitlines()]
        at = lambda prefix: next(i for i, line in enumerate(lines) if line.startswith(prefix))
        self.assertLess(at('PHASE=promoted'), at('on "$NEW" timers-on'))
        self.assertLess(at('on "$NEW" timers-on'), at('first_point "$NEW"'))
        self.assertLess(at('first_point "$NEW"'), at('note done'))
        self.assertIn('"newHostPoint\\":\\"$NP\\"', lines[at('note done')])


if __name__ == '__main__':
    unittest.main()
