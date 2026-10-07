"""google_credentials: the explicit loader, with real google-auth and a local token server.

    python3 proofs/google_credentials_contract.py

A throwaway RSA key is generated per run and wrapped in a service-account JSON
in Google's format whose token_uri is a LOCAL fake OAuth server. google-auth
signs a real JWT and exchanges it there; the fake verifies RS256 against the
throwaway public key, iss = client_email, scope = cloud-platform and
aud = token_uri. No request leaves 127.0.0.1.
"""

import json
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import google_credentials as gc  # noqa: E402
from proof_support import CLOUD_PLATFORM, EXPECTED_PROJECT, GOOGLE_TOKEN_AUDIENCE, FakeGoogle, LogCapture, throwaway_service_account  # noqa: E402


class Loader(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = FakeGoogle().start()
        cls.info, public = throwaway_service_account(cls.fake.token_uri)
        cls.fake.trust(cls.info, public)
        cls.raw = json.dumps(cls.info)
        cls.tmp = tempfile.mkdtemp(prefix="rora-cred-proof-")
        cls.path = os.path.join(cls.tmp, "sa.json")
        with open(cls.path, "w") as handle:
            handle.write(cls.raw)
        os.chmod(cls.path, 0o600)
        # Fragments that must never appear in logs or status output.
        body = cls.info["private_key"].splitlines()
        cls.secrets = [body[5], body[10], cls.info["private_key_id"], "AIzaFixtureIgnoredKey123"]

    @classmethod
    def tearDownClass(cls):
        cls.fake.stop()
        os.unlink(cls.path)
        os.rmdir(cls.tmp)

    def setUp(self):
        gc.reset_default_loader()

    def assert_no_secret(self, text):
        for fragment in self.secrets:
            self.assertNotIn(fragment, text)

    def test_json_variable(self):
        loader = gc.GoogleCredentialLoader({gc.ENV_JSON: self.raw})
        status = loader.status()
        self.assertEqual((status.status, status.source, status.credential_type, status.project_id, status.principal),
                         ("configured", "env_json", "service_account", EXPECTED_PROJECT, self.info["client_email"]))
        self.assertEqual(list(loader.credentials().scopes), [CLOUD_PLATFORM])
        self.assert_no_secret(json.dumps(status.public()))

    def test_file_variable(self):
        status = gc.GoogleCredentialLoader({gc.ENV_FILE: self.path}).status()
        self.assertEqual((status.status, status.source), ("configured", "env_file"))

    def test_adc_path(self):
        status = gc.GoogleCredentialLoader({gc.ENV_ADC: self.path}).status()
        self.assertEqual((status.status, status.source), ("configured", "adc"))

    def test_adc_through_google_auth_default(self):
        with patch.dict(os.environ, {gc.ENV_ADC: self.path}, clear=False):
            for name in (gc.ENV_JSON, gc.ENV_FILE):
                os.environ.pop(name, None)
            loader = gc.GoogleCredentialLoader()
            self.assertEqual(loader.status().source, "adc")
            self.assertTrue(loader.verify_token()["ok"])

    def test_raw_json_in_google_application_credentials_is_refused(self):
        with LogCapture() as logs:
            status = gc.GoogleCredentialLoader({gc.ENV_ADC: self.raw}).status()
        self.assertEqual((status.status, status.reason), ("invalid", "google_application_credentials_must_be_a_path"))
        self.assert_no_secret(logs.text() + json.dumps(status.public()))

    def test_order_and_no_silent_fallback(self):
        both = gc.GoogleCredentialLoader({gc.ENV_JSON: self.raw, gc.ENV_FILE: "/nonexistent", gc.ENV_ADC: "/nonexistent"})
        self.assertEqual(both.status().source, "env_json")
        broken = gc.GoogleCredentialLoader({gc.ENV_JSON: "{not json", gc.ENV_FILE: self.path})
        self.assertEqual((broken.status().status, broken.status().source), ("invalid", "env_json"))
        self.assertRaises(gc.CredentialsUnavailable, broken.credentials)

    def test_refusals(self):
        cases = {
            "service_account_json_unparseable": {gc.ENV_JSON: "{oops"},
            "user_credentials_not_allowed": {gc.ENV_JSON: json.dumps({"type": "authorized_user", "client_id": "x",
                                                                      "client_secret": "y", "refresh_token": "z"})},
            "unsupported_credential_type": {gc.ENV_JSON: json.dumps({"type": "api_key"})},
            "service_account_fields_missing": {gc.ENV_JSON: json.dumps({**self.info, "private_key": ""})},
            "credentials_rejected": {gc.ENV_JSON: json.dumps({**self.info, "private_key": "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----\n"})},
            "credentials_file_not_found": {gc.ENV_FILE: "/nonexistent/sa.json"},
            "file_variable_contains_json": {gc.ENV_FILE: self.raw},
            "credentials_not_an_object": {gc.ENV_JSON: "[1,2]"},
            "external_account_source_not_supported": {gc.ENV_JSON: json.dumps({
                "type": "external_account", "audience": "x", "subject_token_type": "y", "token_url": "z",
                "credential_source": {"executable": {"command": "/bin/true"}}})},
        }
        for reason, env in cases.items():
            with self.subTest(reason=reason), LogCapture() as logs:
                status = gc.GoogleCredentialLoader(env).status()
                self.assertEqual((status.status, status.reason), ("invalid", reason))
                self.assert_no_secret(logs.text())

    def test_missing(self):
        status = gc.GoogleCredentialLoader({}).status()
        self.assertEqual((status.status, status.reason), ("missing", "no_credentials_configured"))

    def test_api_key_variable_is_ignored_and_named_once(self):
        env = {gc.IGNORED_API_KEY_ENV: "AIzaFixtureIgnoredKey123"}
        with LogCapture() as logs:
            first = gc.GoogleCredentialLoader(env).status()
            gc.GoogleCredentialLoader(env).status()
        self.assertEqual(first.status, "missing")
        self.assertEqual(first.ignored_env, (gc.IGNORED_API_KEY_ENV,))
        mentions = [r for r in logs.records if "Ignoring" in r.getMessage()]
        self.assertEqual(len(mentions), 1)
        self.assertEqual(mentions[0].extra["variable"], gc.IGNORED_API_KEY_ENV)
        self.assert_no_secret(logs.text())

    def test_real_jwt_exchange_and_refusal(self):
        loader = gc.GoogleCredentialLoader({gc.ENV_JSON: self.raw})
        before = len(self.fake.assertions)
        with LogCapture() as logs:
            self.assertTrue(loader.verify_token()["ok"])
        verified = self.fake.assertions[before]
        self.assertEqual(verified["header"]["alg"], "RS256")
        self.assertEqual(verified["claims"]["iss"], self.info["client_email"])
        self.assertEqual(verified["claims"]["scope"], CLOUD_PLATFORM)
        # google-auth's assertion audience is Google's token endpoint, which is a
        # real key's token_uri; the exchange itself went to this key's token_uri.
        self.assertEqual(verified["claims"]["aud"], GOOGLE_TOKEN_AUDIENCE)
        self.assertGreater(self.fake.token_requests, 0)
        self.fake.token_mode = "fail"
        try:
            refused = gc.GoogleCredentialLoader({gc.ENV_JSON: self.raw}).verify_token()
        finally:
            self.fake.token_mode = "ok"
        self.assertEqual(refused, {"ok": False, "errorType": "RefreshError"})
        self.assert_no_secret(logs.text())

    def test_authorized_session_carries_the_bearer(self):
        loader = gc.GoogleCredentialLoader({gc.ENV_JSON: self.raw})
        session = loader.session()
        response = session.post(self.fake.base_url + "/v1/videos:annotate",
                                json={"inputContent": "AAAA", "features": ["EXPLICIT_CONTENT_DETECTION"]})
        self.assertEqual(response.status_code, 200)
        self.assertIn("/operations/", response.json()["name"])
        keyed = loader.session().post(self.fake.base_url + "/v1/videos:annotate?key=AIzaX",
                                      json={"inputContent": "AAAA", "features": ["EXPLICIT_CONTENT_DETECTION"]})
        self.assertEqual(keyed.status_code, 401)


if __name__ == "__main__":
    unittest.main(verbosity=1)
