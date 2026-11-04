"""Execute actual worker functions offline; a forbidden classifier call fails the proof.
No worker import/bootstrap, environment loading, provider call, media or network.
"""
import ast
import logging
from pathlib import Path
from typing import Any, Dict
import unittest
from unittest.mock import Mock

source = Path(__file__).resolve().parents[6] / 'embed-worker/rora_embed_worker.py'

class DeliveryWorker(unittest.TestCase):
    def setUp(self):
        tree = ast.parse(source.read_text())
        names = {'screen_admission', 'run_media_job'}
        body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
        assert len(body) == 2
        self.scan = Mock(return_value={'action': 'ordinary'})
        self.policy = Mock(side_effect=AssertionError('classifier reached'))
        self.ns = dict(Any=Any, Dict=Dict, logger=logging.getLogger('fixture'),
                       current_policy=self.policy, _table_exists=lambda _: True,
                       find_admission=lambda *_: {'state': 'released'},
                       admission_functions_available=lambda: True,
                       finalize_media_job=lambda _, result: result,
                       screen_message_media=self.scan)
        exec(compile(ast.Module(body=body, type_ignores=[]), str(source), 'exec'), self.ns)
        self.row = dict(id=1, attempts=0, subject_type='verse_chat_message', subject_id='11111111-1111-4111-8111-111111111111',
                        media_url='fixture', media_type='image', verse_type='aesthetic_club',
                        user_id=30, subaccount_id=1, channel_key='1:main:general')

    def test_per_url_hook_job_is_covered_by_released_admission(self):
        result = self.ns['run_media_job'](self.row)
        self.assertEqual(result['reason'], 'covered_by_admission')
        self.scan.assert_not_called(); self.policy.assert_not_called()

    def test_stale_function_job_never_fetches_or_classifies_released_media(self):
        result = self.ns['run_media_job']({**self.row, 'via': 'function', 'admission': {'state': 'released'}})
        self.assertEqual(result['reason'], 'admission_not_checking')
        self.scan.assert_not_called(); self.policy.assert_not_called()

    def test_intermediate_superseded_admission_never_classifies(self):
        result = self.ns['run_media_job']({**self.row, 'via': 'function', 'admission': {'state': 'superseded'}})
        self.assertEqual(result['reason'], 'admission_not_checking')
        self.scan.assert_not_called(); self.policy.assert_not_called()

    def test_legacy_worker_fallback_still_skips_released(self):
        self.ns['admission_functions_available'] = lambda: False
        self.assertEqual(self.ns['run_media_job'](self.row)['reason'], 'admission_not_checking')
        self.policy.assert_not_called()

    def test_ordinary_unadmitted_media_still_reaches_its_scanner(self):
        self.ns['find_admission'] = lambda *_: None
        self.assertEqual(self.ns['run_media_job'](self.row)['action'], 'ordinary')
        self.scan.assert_called_once()

    def test_checking_negative_control_reaches_policy_and_fails(self):
        with self.assertRaisesRegex(AssertionError, 'classifier reached'):
            self.ns['screen_admission']((1, 0), {'state': 'checking'})
        self.policy.assert_called_once()

unittest.main(verbosity=2)
