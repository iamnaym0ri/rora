"""Explicit Google credentials for Video Intelligence (contract §5).

Video Intelligence documents OAuth with the `cloud-platform` scope through a
service account or Application Default Credentials. An API key is not a
documented way in, so the old `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` is ignored —
and said to be ignored, once, by name, so an operator who set it is not left
believing it does something.

ORDER (first one present wins; a broken one is reported, never skipped over):

    1. RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON   the credential JSON itself
    2. RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE   a path to that JSON
    3. GOOGLE_APPLICATION_CREDENTIALS                 ADC: a PATH, never JSON

GOOGLE_APPLICATION_CREDENTIALS is defined by Google as a filesystem path. Raw
JSON pasted into it is refused with a reason that says so, instead of failing
later as "file not found" with the secret echoed into an error message.

A broken higher-priority source is NOT silently replaced by a lower one: the
operator configured that one, and quietly using another identity would make
the capability report lie about what is in force.

Accepted credential types: `service_account`, and the keyless
`external_account` (workload identity federation) with a file or URL
credential source. Each is built with google-auth's type-specific loader after
this module has validated the type (google-auth deprecates its generic loaders
because they accept any type). `authorized_user` — a person's gcloud login —
is refused: a production worker must not act as somebody. Executable and AWS
external sources are refused rather than run.

Nothing here logs, returns or stores key material. Status carries the source,
the credential type, the project id and the service-account email (an identity,
not a secret), and a reason code.
"""

from __future__ import annotations

import json
import logging
import os
import threading
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, Mapping, Optional

logger = logging.getLogger("embed_worker.google_credentials")

SCOPE = "https://www.googleapis.com/auth/cloud-platform"
ENV_JSON = "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON"
ENV_FILE = "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE"
ENV_ADC = "GOOGLE_APPLICATION_CREDENTIALS"
IGNORED_API_KEY_ENV = "GOOGLE_VIDEO_INTELLIGENCE_API_KEY"

ALLOWED_TYPES = frozenset({"service_account", "external_account"})
MAX_CREDENTIAL_FILE_BYTES = 64 * 1024

_ignored_logged = False
_ignored_lock = threading.Lock()


class CredentialsUnavailable(RuntimeError):
    """Raised instead of returning credentials. Carries only the public status."""

    def __init__(self, status: "CredentialStatus"):
        super().__init__(status.reason or status.status)
        self.status = status


@dataclass(frozen=True)
class CredentialStatus:
    status: str                       # configured | missing | invalid
    source: Optional[str] = None      # env_json | env_file | adc
    reason: Optional[str] = None
    credential_type: Optional[str] = None
    project_id: Optional[str] = None
    principal: Optional[str] = None
    ignored_env: tuple = field(default_factory=tuple)

    def public(self) -> Dict[str, Any]:
        """Safe to log and to serve from /moderation/capabilities."""
        return {"status": self.status, "source": self.source, "reason": self.reason,
                "credentialType": self.credential_type, "projectId": self.project_id,
                "principal": self.principal, "scope": SCOPE, "ignoredEnv": list(self.ignored_env)}


def _log_ignored_api_key_once(env: Mapping[str, str]) -> tuple:
    global _ignored_logged
    if not str(env.get(IGNORED_API_KEY_ENV) or "").strip():
        return ()
    with _ignored_lock:
        if not _ignored_logged:
            _ignored_logged = True
            logger.warning("Ignoring an environment variable: Video Intelligence uses service-account auth",
                           extra={"extra": {"variable": IGNORED_API_KEY_ENV}})
    return (IGNORED_API_KEY_ENV,)


def _looks_like_json(value: str) -> bool:
    stripped = value.lstrip()
    return stripped.startswith("{") or stripped.startswith("[") or "\n" in value


class GoogleCredentialLoader:
    """Resolve, cache and hand out an authorized session.

    The hooks exist for tests: `from_info(info, scopes)` and
    `from_file(path, scopes)` build credentials, `session_factory(credentials)`
    builds the HTTP session. Production uses google-auth.
    """

    def __init__(self, env: Optional[Mapping[str, str]] = None, *,
                 from_info: Optional[Callable] = None, from_file: Optional[Callable] = None,
                 session_factory: Optional[Callable] = None):
        self._env = env if env is not None else os.environ
        self._from_info = from_info
        self._from_file = from_file
        self._session_factory = session_factory
        self._lock = threading.Lock()
        self._loaded = False
        self._status: Optional[CredentialStatus] = None
        self._credentials = None
        self._local = threading.local()

    # ── resolution ──────────────────────────────────────────────────────────

    def _invalid(self, source: str, reason: str, ignored: tuple) -> CredentialStatus:
        logger.error("Video Intelligence credentials are unusable",
                     extra={"extra": {"source": source, "reason": reason}})
        return CredentialStatus("invalid", source, reason, ignored_env=ignored)

    def _build(self, info: Any, source: str, ignored: tuple):
        if not isinstance(info, dict):
            return None, self._invalid(source, "credentials_not_an_object", ignored)
        kind = info.get("type")
        if kind == "authorized_user":
            return None, self._invalid(source, "user_credentials_not_allowed", ignored)
        if kind not in ALLOWED_TYPES:
            return None, self._invalid(source, "unsupported_credential_type", ignored)
        if kind == "service_account":
            missing = [k for k in ("client_email", "private_key", "token_uri")
                       if not isinstance(info.get(k), str) or not info.get(k).strip()]
            if missing:
                return None, self._invalid(source, "service_account_fields_missing", ignored)
        if kind == "external_account":
            origin = info.get("credential_source") if isinstance(info.get("credential_source"), dict) else {}
            if not (origin.get("file") or origin.get("url")) or origin.get("executable") or origin.get("environment_id"):
                return None, self._invalid(source, "external_account_source_not_supported", ignored)
        try:
            credentials = self._credentials_from_info(info)
        except Exception as exc:  # noqa: BLE001 - the library message is never surfaced
            logger.error("Credential library rejected the configured credentials",
                         extra={"extra": {"source": source, "error_type": type(exc).__name__}})
            return None, CredentialStatus("invalid", source, "credentials_rejected", ignored_env=ignored)
        principal = info.get("client_email") if kind == "service_account" else (
            "impersonated" if info.get("service_account_impersonation_url") else None)
        status = CredentialStatus("configured", source, None, kind,
                                  info.get("project_id") or info.get("quota_project_id"),
                                  principal if isinstance(principal, str) else None, ignored)
        return credentials, status

    def _credentials_from_info(self, info: dict):
        if self._from_info is not None:
            return self._from_info(info, [SCOPE])
        if info.get("type") == "service_account":
            from google.oauth2 import service_account
            return service_account.Credentials.from_service_account_info(info, scopes=[SCOPE])
        from google.auth import identity_pool
        return identity_pool.Credentials.from_info(info, scopes=[SCOPE])

    def _read_json_file(self, path: str, source: str, ignored: tuple):
        try:
            if not os.path.isfile(path):
                return None, self._invalid(source, "credentials_file_not_found", ignored)
            if os.path.getsize(path) > MAX_CREDENTIAL_FILE_BYTES:
                return None, self._invalid(source, "credentials_file_too_large", ignored)
            with open(path, "r", encoding="utf-8") as handle:
                return json.load(handle), None
        except (OSError, ValueError):
            return None, self._invalid(source, "credentials_file_unreadable", ignored)

    def _resolve(self):
        env = self._env
        ignored = _log_ignored_api_key_once(env)

        raw = str(env.get(ENV_JSON) or "").strip()
        if raw:
            try:
                info = json.loads(raw)
            except ValueError:
                return None, self._invalid("env_json", "service_account_json_unparseable", ignored)
            return self._build(info, "env_json", ignored)

        path = str(env.get(ENV_FILE) or "").strip()
        if path:
            if _looks_like_json(path):
                return None, self._invalid("env_file", "file_variable_contains_json", ignored)
            info, failure = self._read_json_file(path, "env_file", ignored)
            if failure:
                return None, failure
            return self._build(info, "env_file", ignored)

        adc = str(env.get(ENV_ADC) or "").strip()
        if adc:
            if _looks_like_json(adc):
                # Google defines this variable as a path. Raw JSON here is a
                # configuration mistake; refuse it plainly rather than letting
                # google-auth report "file not found" with the value inside.
                return None, self._invalid("adc", "google_application_credentials_must_be_a_path", ignored)
            info, failure = self._read_json_file(adc, "adc", ignored)
            if failure:
                return None, failure
            credentials, status = self._build(info, "adc", ignored)
            if credentials is None or self._from_info is not None or self._env is not os.environ:
                return credentials, status
            try:
                credentials = self._adc_credentials(adc)
            except Exception as exc:  # noqa: BLE001
                logger.error("Application Default Credentials could not be loaded",
                             extra={"extra": {"error_type": type(exc).__name__}})
                return None, CredentialStatus("invalid", "adc", "credentials_rejected", ignored_env=ignored)
            return credentials, status

        return None, CredentialStatus("missing", None, "no_credentials_configured", ignored_env=ignored)

    def _adc_credentials(self, path: str):
        """The documented ADC entry point, for this process's own environment.

        The file was already read and its type validated above; for another
        environment mapping (tests, the setup check) the type-specific loader
        built the same credentials from the same file.
        """
        if self._from_file is not None:
            return self._from_file(path, [SCOPE])
        import google.auth
        credentials, _project = google.auth.default(scopes=[SCOPE])
        return credentials

    def _ensure(self):
        with self._lock:
            if not self._loaded:
                self._credentials, self._status = self._resolve()
                self._loaded = True

    # ── public surface ──────────────────────────────────────────────────────

    def status(self) -> CredentialStatus:
        self._ensure()
        return self._status

    def configured(self) -> bool:
        return self.status().status == "configured"

    def credentials(self):
        self._ensure()
        if self._credentials is None:
            raise CredentialsUnavailable(self._status)
        return self._credentials

    def session(self):
        """One AuthorizedSession per thread; google-auth refreshes the token
        before expiry and once more on a 401."""
        credentials = self.credentials()
        session = getattr(self._local, "session", None)
        if session is None:
            if self._session_factory is not None:
                session = self._session_factory(credentials)
            else:
                from google.auth.transport.requests import AuthorizedSession
                session = AuthorizedSession(credentials)
            self._local.session = session
        return session

    def verify_token(self) -> Dict[str, Any]:
        """Fetch a token (a network call to Google's token endpoint).

        For the operator's live probe. Returns only whether it worked and when
        the token expires; the token itself never leaves this function.
        """
        credentials = self.credentials()
        try:
            from google.auth.transport.requests import Request
            credentials.refresh(Request())
        except Exception as exc:  # noqa: BLE001
            logger.error("Token refresh failed", extra={"extra": {"error_type": type(exc).__name__}})
            return {"ok": False, "errorType": type(exc).__name__}
        expiry = getattr(credentials, "expiry", None)
        return {"ok": bool(getattr(credentials, "valid", False)),
                "expiresAt": expiry.isoformat() if expiry is not None else None}


_default_loader: Optional[GoogleCredentialLoader] = None
_default_lock = threading.Lock()


def default_loader() -> GoogleCredentialLoader:
    global _default_loader
    with _default_lock:
        if _default_loader is None:
            _default_loader = GoogleCredentialLoader()
        return _default_loader


def reset_default_loader() -> None:
    """For tests and for an operator-driven reload."""
    global _default_loader, _ignored_logged
    with _default_lock:
        _default_loader = None
    with _ignored_lock:
        _ignored_logged = False
