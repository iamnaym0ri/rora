import hashlib, importlib.util, json, tempfile, unittest
from pathlib import Path

source = Path(__file__).resolve().parents[2] / 'embed-worker/legal_release.py'
spec = importlib.util.spec_from_file_location('legal_release', source)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

REPO = source.parents[1]


def document(kind, version, body):
    text = json.dumps(body)
    digest = hashlib.sha256(text.encode()).hexdigest()
    return {'id': f'{kind}:{version}:{digest[:16]}', 'kind': kind, 'version': version,
            'sha256': digest, 'contentText': text, 'content': body}


def catalog():
    terms = document('terms', '2026-03-12', {'title': 'Terms'})
    privacy = document('privacy', '2026-09-05', {'title': 'Privacy'})
    return {'documents': {terms['id']: terms, privacy['id']: privacy},
            'current': {'terms': terms['id'], 'privacy': privacy['id']}}


class WorkerRelease(unittest.TestCase):
    # The worker asks whether the documents in force can be attested. It must
    # NOT ask whether a future pair may be activated: that answer is false on
    # purpose during the notice period, and demanding it took the service down.

    def test_the_documents_actually_in_force_are_accepted(self):
        selected = module.assert_legal_release_ready()
        self.assertEqual(set(selected), {'terms', 'privacy'})
        shipped = json.loads((REPO / 'shared/legal/catalog.json').read_text())
        for kind, doc in selected.items():
            self.assertEqual(doc['id'], shipped['current'][kind])

    def test_an_unactivated_future_pair_does_not_block_the_worker(self):
        release = json.loads((REPO / 'shared/legal/release.json').read_text())
        self.assertIsNot(release.get('activationAllowed'), True)
        self.assertIsNone(release.get('effectiveDate'))
        module.assert_legal_release_ready()  # still starts

    def test_a_swapped_body_cannot_keep_its_name(self):
        data = catalog()
        selected = data['current']['privacy']
        data['documents'][selected]['contentText'] = json.dumps({'title': 'altered'})
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'catalog.json').write_text(json.dumps(data))
            with self.assertRaisesRegex(RuntimeError, 'legal_release_not_ready'):
                module.assert_legal_release_ready(d)

    def test_a_renamed_document_is_refused(self):
        data = catalog()
        old = data['current']['terms']
        doc = dict(data['documents'][old], version='9999-01-01')
        data['documents'] = {**data['documents'], old: doc}
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'catalog.json').write_text(json.dumps(data))
            with self.assertRaisesRegex(RuntimeError, 'legal_release_not_ready'):
                module.assert_legal_release_ready(d)

    def test_no_source_at_all_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(RuntimeError, 'legal_release_not_ready'):
                module.assert_legal_release_ready(d)  # empty directory
        # In the deployed image no shared/legal exists at any level, which is
        # what the search must report so the database becomes the source.
        self.assertIsNone(module.find_shared_legal(tempfile.gettempdir()))
        original = module.find_shared_legal
        module.find_shared_legal = lambda *a, **k: None
        try:
            with self.assertRaisesRegex(RuntimeError, 'legal_release_not_ready'):
                module.assert_legal_release_ready(root=None, database_url='')
        finally:
            module.find_shared_legal = original

    def test_the_directory_is_found_by_searching_not_by_counting(self):
        # The old guard used parents[1], which became '/shared/legal' once the
        # image flattened embed-worker/ into /app.
        self.assertEqual(module.find_shared_legal(), REPO / 'shared' / 'legal')
        nested = source.parent / 'proofs'
        if nested.is_dir():
            self.assertEqual(module.find_shared_legal(nested), REPO / 'shared' / 'legal')


if __name__ == '__main__':
    unittest.main()
