"""tools/verify_video_setup.py against the local fake Google. Offline.

    python3 proofs/verify_tool_contract.py

Without --probe: credentials + a real JWT exchange at the fake token server,
and NO annotate call. With --probe: exactly one annotate call and a completed
operation. Output never contains the key, the token or the account name.
"""

import io
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "tools"))

import verify_video_setup as tool  # noqa: E402
from proof_support import EXPECTED_PROJECT, FakeGoogle, throwaway_service_account  # noqa: E402


class VerifyTool(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = FakeGoogle().start()
        cls.info, public = throwaway_service_account(cls.fake.token_uri)
        cls.fake.trust(cls.info, public)
        cls.env = {"RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON": json.dumps(cls.info)}
        cls.secrets = [cls.info["private_key"].splitlines()[4], cls.info["private_key_id"],
                       cls.info["client_email"].split("@")[0]]

    @classmethod
    def tearDownClass(cls):
        cls.fake.stop()

    def run_tool(self, argv, env=None):
        out = io.StringIO()
        code = tool.main(argv, env=self.env if env is None else env, base_url=self.fake.base_url, out=out,
                         poll_seconds=0.05)
        text = out.getvalue()
        for secret in self.secrets:
            self.assertNotIn(secret, text)
        for token in self.fake.issued:
            self.assertNotIn(token, text)
        return code, dict(line.split(": ", 1) for line in text.strip().splitlines())

    def test_without_probe_no_annotate_call(self):
        before = len(self.fake.submits)
        code, facts = self.run_tool([])
        self.assertEqual(code, 0)
        self.assertEqual((facts["credential_status"], facts["credential_source"], facts["token_minted"],
                          facts["project_matches_expected"], facts["service_account_domain"]),
                         ("configured", "env_json", "yes", "yes", f"{EXPECTED_PROJECT}.iam.gserviceaccount.com"))
        self.assertEqual(len(self.fake.submits), before)

    def test_probe_submits_once_and_reports_completion(self):
        before = len(self.fake.submits)
        code, facts = self.run_tool(["--probe"])
        self.assertEqual(code, 0, facts)
        self.assertEqual(len(self.fake.submits), before + 1)
        self.assertEqual((facts["annotate_http_status"], facts["operation_done"], facts["coverage_complete"],
                          facts["peak_pornography_likelihood"]), ("200", "yes", "yes", "VERY_UNLIKELY"))

    def test_adapter_screens_one_clip_through_the_worker_path(self):
        # The worker's own adapter, mapping and decision: a benign clip is
        # released with a complete video check, after exactly one submit.
        before = len(self.fake.submits)
        code, facts = self.run_tool(["--adapter"])
        self.assertEqual(code, 0, facts)
        self.assertEqual(len(self.fake.submits), before + 1)
        self.assertEqual((facts["media_class"], facts["required"], facts["video_check"], facts["video_outcome"],
                          facts["coverage_complete"], facts["submits"], facts["decision"], facts["result"]),
                         ("video", "suitability.video", "completed", "pass", "yes", "1", "release", "OK"))

    def test_adapter_is_not_a_rubber_stamp(self):
        # The same path refuses or holds what the mapping says to, and says so.
        saved = list(self.fake.scenarios)
        try:
            self.fake.scenarios[:] = [{"likelihood": "VERY_LIKELY"}]
            code, facts = self.run_tool(["--adapter"])
        finally:
            self.fake.scenarios[:] = saved
        self.assertEqual(code, 4, facts)
        self.assertEqual(facts["video_check"], "completed")
        self.assertNotEqual(facts["decision"], "release")
        self.assertEqual(facts["result"], "FAIL adapter")
        # Without credentials nothing is submitted and it says why.
        self.assertEqual(self.run_tool(["--adapter"], env={})[0], 1)

    def test_failures_have_distinct_exit_codes(self):
        self.assertEqual(self.run_tool([], env={})[0], 1)
        code, facts = self.run_tool([], env={"GOOGLE_APPLICATION_CREDENTIALS": json.dumps(self.info)})
        self.assertEqual((code, facts["reason"]), (1, "google_application_credentials_must_be_a_path"))
        self.fake.token_mode = "fail"
        try:
            self.assertEqual(self.run_tool([])[0], 2)
        finally:
            self.fake.token_mode = "ok"
        self.assertEqual(self.run_tool(["--expect-project", "some-other-project"])[0], 3)
        self.fake.api_mode = "disabled"
        try:
            code, facts = self.run_tool(["--probe"])
            self.assertEqual((code, facts["annotate_http_status"], facts["annotate_error"]),
                             (4, "403", "api_disabled SERVICE_DISABLED"))
        finally:
            self.fake.api_mode = "ok"

    def test_file_and_adc_variants(self):
        directory = tempfile.mkdtemp()
        path = os.path.join(directory, "sa.json")
        with open(path, "w") as handle:
            json.dump(self.info, handle)
        try:
            for variable, source in (("RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE", "env_file"),
                                     ("GOOGLE_APPLICATION_CREDENTIALS", "adc")):
                code, facts = self.run_tool([], env={variable: path})
                self.assertEqual((code, facts["credential_source"], facts["token_minted"]), (0, source, "yes"))
        finally:
            os.unlink(path)
            os.rmdir(directory)


if __name__ == "__main__":
    unittest.main(verbosity=1)
