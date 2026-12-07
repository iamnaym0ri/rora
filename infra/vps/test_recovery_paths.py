#!/usr/bin/env python3
"""recovery-paths.py (#2989): the job's write paths against its unit.  python3 infra/vps/test_recovery_paths.py"""
import contextlib, importlib.util, io, json, os, pathlib, stat, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('recovery_paths', HERE / 'recovery-paths.py')
paths = importlib.util.module_from_spec(spec); spec.loader.exec_module(paths)
UNIT = (HERE / 'rora-recovery.service').read_text()
SAME_HOST = {'approved': True, 'keyRecoveryTested': True, 'destinationMode': 'same_host',
             'destination': '/var/backups/rora-recovery', 'staging': '/var/lib/rora-recovery'}


class Scratch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.root = pathlib.Path(self.tmp.name)
        (self.root / 'var/lib/rora-recovery').mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()


class UnitParsing(unittest.TestCase):
    def test_the_shipped_unit_lists_three_optional_paths(self):
        self.assertEqual(paths.unit_write_paths(UNIT), [
            ('/var/lib/rora-recovery', True), ('/mnt/rora-approved-recovery', True), ('/var/backups/rora-recovery', True)])

    def test_lines_add_up_and_an_empty_assignment_resets(self):
        text = 'ReadWritePaths=/a -/b\nReadWritePaths=\nReadWritePaths=+/c\nReadWritePaths=-/d'
        self.assertEqual(paths.unit_write_paths(text), [('/c', False), ('/d', True)])


class Check(Scratch):
    def test_the_2986_case_a_missing_same_host_destination_fails(self):
        result = paths.check(SAME_HOST, UNIT, fs_root=self.root)
        self.assertFalse(result['ok'])
        self.assertEqual(result['problems'], ['destination_missing'])
        self.assertEqual(result['paths']['destination'], {'path': '/var/backups/rora-recovery', 'listed': True, 'exists': False})

    def test_create_makes_it_0700_and_then_it_passes(self):
        result = paths.check(SAME_HOST, UNIT, create=True, fs_root=self.root)
        self.assertTrue(result['ok'], result)
        made = self.root / 'var/backups/rora-recovery'
        self.assertEqual(stat.S_IMODE(made.stat().st_mode), 0o700)
        self.assertEqual(result['unused'], ['/mnt/rora-approved-recovery'])  # the other mode's mount: not a failure

    def test_a_destination_the_unit_does_not_list_fails_even_if_it_exists(self):
        config = {**SAME_HOST, 'destination': '/srv/points'}
        result = paths.check(config, UNIT, create=True, fs_root=self.root)
        self.assertIn('destination_not_writable_in_unit', result['problems'])

    def test_a_status_file_outside_the_listed_paths_fails(self):
        config = {**SAME_HOST, 'statusFile': '/srv/status/status.json'}
        (self.root / 'srv/status').mkdir(parents=True)
        result = paths.check(config, UNIT, create=True, fs_root=self.root)
        self.assertEqual(result['problems'], ['status_not_writable_in_unit'])

    def test_a_missing_staging_directory_fails(self):
        (self.root / 'var/lib/rora-recovery').rmdir()
        self.assertIn('staging_missing', paths.check(SAME_HOST, UNIT, create=True, fs_root=self.root)['problems'])

    def test_a_group_readable_destination_fails(self):
        made = self.root / 'var/backups/rora-recovery'; made.mkdir(parents=True); os.chmod(made, 0o750)
        self.assertEqual(paths.check(SAME_HOST, UNIT, fs_root=self.root)['problems'], ['destination_not_root_0700'])

    def test_an_unapproved_config_is_not_checked(self):
        result = paths.check({**SAME_HOST, 'approved': False}, UNIT, fs_root=self.root)
        self.assertEqual((result['ok'], result['skipped']), (True, 'config_not_approved'))
        self.assertFalse((self.root / 'var/backups/rora-recovery').exists())


class Cli(Scratch):
    def run_main(self, create):
        staging, dest = self.root / 'var/lib/rora-recovery', self.root / 'dest'
        config = {**SAME_HOST, 'staging': str(staging), 'destination': str(dest), 'statusFile': str(staging / 'status.json')}
        (self.root / 'config.json').write_text(json.dumps(config))
        (self.root / 'unit').write_text(f'[Service]\nReadWritePaths=-{staging} -{dest}\n')
        out, err = io.StringIO(), io.StringIO()
        argv = ['--config', str(self.root / 'config.json'), '--unit', str(self.root / 'unit')] + (['--create'] if create else [])
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = paths.main(argv)
        return code, json.loads(out.getvalue()), err.getvalue()

    def test_fails_loudly_then_passes_after_create(self):
        code, result, err = self.run_main(create=False)
        self.assertEqual((code, result['problems']), (1, ['destination_missing']))
        self.assertIn('FAIL recovery-paths: destination_missing', err)
        code, result, err = self.run_main(create=True)
        self.assertEqual((code, result['ok'], err), (0, True, ''))


class Installer(unittest.TestCase):
    def test_install_recovery_runs_the_check_with_create_and_stops_on_failure(self):
        text = (HERE / 'install-recovery.sh').read_text()
        self.assertIn('install -m 0755 "$HERE/recovery-paths.py" /opt/rora-recovery/recovery-paths.py', text)
        self.assertRegex(text, r'paths_check /opt/rora-recovery/recovery-paths\.py --create \|\| \{ .*exit 1; \}')
        self.assertIn('if [ "${1:-}" = --check ]; then paths_check "$HERE/recovery-paths.py"; exit $?; fi', text)

    def test_the_kit_ships_it(self):
        self.assertIn('vps/recovery-paths.py', (HERE.parent / 'datahost' / 'rora-datahost').read_text())


if __name__ == '__main__':
    unittest.main()
