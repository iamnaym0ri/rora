"""The worker must not process user media under documents Rora cannot attest.

That is a narrower question than whether a *future* Terms and Privacy pair may
be activated, and conflating the two took this service offline. The previous
guard demanded `activationAllowed`, all fourteen release requirements and an
effective date already in the past — conditions that are false on purpose while
existing account holders are inside the advance-notice period for those
documents. `shared/legal/releaseGuard.mjs` draws the same line on the Node side:
serving depends on the documents actually in force, activation is its own gate.

The selected pair is read from the database this worker already connects to.
That is not a workaround for packaging — it is the better source. The service
builds from `/embed-worker`, so the repository's root `shared/` is not in its
image at all, and the database holds the same record the Node runtime selects
from, so the two cannot drift apart. Files are still used when they are present,
which is the local and test case.

Nothing here relaxes a purpose restriction. The poller, model loading and any
source ingestion keep their own switches; this only decides whether the
documents in force can be attested at all.
"""
import hashlib
import json
import os
from pathlib import Path

CURRENT_KINDS = ('terms', 'privacy')


def _attest(kind, document):
    """A document is attestable when its bytes, its digest and its id agree."""
    text = document['contentText']
    digest = hashlib.sha256(text.encode()).hexdigest()
    if digest != document['sha256']:
        raise ValueError(f'{kind}_digest_mismatch')
    # The id carries the digest, so a swapped body cannot keep its name.
    if document['id'] != f"{kind}:{document['version']}:{digest[:16]}":
        raise ValueError(f'{kind}_identity_mismatch')
    if document.get('content') is not None and json.loads(text) != document['content']:
        raise ValueError(f'{kind}_content_mismatch')
    return document


def find_shared_legal(start=None):
    """Walk up for shared/legal rather than counting directory levels.

    The old guard used `parents[1]`, which resolved to `/shared/legal` once the
    image flattened `embed-worker/` to `/app`. Searching removes the assumption.
    """
    here = Path(start or __file__).resolve()
    for directory in (here, *here.parents):
        candidate = directory / 'shared' / 'legal'
        if (candidate / 'catalog.json').is_file():
            return candidate
    return None


def selected_from_files(directory):
    catalog = json.loads((Path(directory) / 'catalog.json').read_text())
    return {kind: _attest(kind, catalog['documents'][catalog['current'][kind]]) for kind in CURRENT_KINDS}


def selected_from_database(database_url):
    import psycopg  # imported here so file-based callers need no driver

    with psycopg.connect(database_url, autocommit=True, connect_timeout=10) as conn:
        with conn.cursor() as cur:
            cur.execute("SET LOCAL statement_timeout='15s'")
            # The least-privilege media worker role reads the same selection
            # through a narrow function (MEDIA_SAFETY_2026-10-06_14); the owner
            # identity can read the tables directly, as before.
            cur.execute("SELECT to_regprocedure('public.media_safety_worker_legal_documents_v1()') IS NOT NULL")
            if cur.fetchone()[0]:
                cur.execute("SELECT kind, id, version, sha256, content_text FROM public.media_safety_worker_legal_documents_v1()")
            else:
                cur.execute("""
                    SELECT d.kind, d.id, d.version, d.sha256, d.content_text
                    FROM public.legal_current_documents c
                    JOIN public.legal_documents d ON d.id IN (c.terms_id, c.privacy_id)
                    WHERE c.singleton
                """)
            rows = cur.fetchall()
    selected = {}
    for kind, identifier, version, sha256, content_text in rows:
        selected[kind] = _attest(kind, {
            'id': identifier, 'version': version, 'sha256': sha256, 'contentText': content_text, 'content': None,
        })
    if set(selected) != set(CURRENT_KINDS):
        raise ValueError('selection_incomplete')
    return selected


def assert_legal_release_ready(root=None, database_url=None):
    """Return the documents in force, or refuse to start.

    Failing closed is deliberate: if the documents cannot be read or do not
    attest, this worker must not process anyone's media under them.
    """
    directory = Path(root) if root is not None else find_shared_legal()
    url = database_url if database_url is not None else os.environ.get('DATABASE_URL', '')
    try:
        if directory is not None:
            return selected_from_files(directory)
        if not url:
            raise ValueError('no_document_source')
        return selected_from_database(url)
    except Exception as error:  # noqa: BLE001 - every failure is the same refusal
        raise RuntimeError('legal_release_not_ready') from error
