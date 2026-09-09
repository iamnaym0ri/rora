"""Worker processing uses the same exact document pair as the Node runtime."""
import hashlib
import json
from datetime import date
from pathlib import Path

REQUIRED = ('operator_identity','contact_and_market_scope','liability_choice','origin_and_cdn',
            'retained_copies','schema_and_workers','deployed_scheduling','provider_configuration',
            'mailbox_delivery','absence_and_removal','age_and_regions','advance_notice',
            'admin_data_handling','reviewedFinalDocuments')

def assert_legal_release_ready(root=None, today=None):
    directory = Path(root) if root is not None else Path(__file__).resolve().parents[1] / 'shared' / 'legal'
    try:
        release = json.loads((directory / 'release.json').read_text())
        catalog = json.loads((directory / 'catalog.json').read_text())
        if release.get('activationAllowed') is not True:
            raise ValueError('unapproved')
        if any(release.get('requirements', {}).get(k) is not True for k in REQUIRED):
            raise ValueError('evidence')
        effective = date.fromisoformat(release['effectiveDate'])
        if effective > (today or date.today()):
            raise ValueError('future')
        for kind in ('terms', 'privacy'):
            selected = catalog['current'][kind]
            doc = catalog['documents'][selected]
            if selected != release['intendedSelection'][kind] or doc['effectiveDate'] != release['effectiveDate']:
                raise ValueError('selection')
            digest = hashlib.sha256(doc['contentText'].encode()).hexdigest()
            if digest != doc['sha256'] or digest != release['documentHashes'][kind] or json.loads(doc['contentText']) != doc['content']:
                raise ValueError('content')
        return release
    except (OSError, KeyError, TypeError, ValueError) as error:
        raise RuntimeError('legal_release_not_ready') from error
