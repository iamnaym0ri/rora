import importlib.util,json,tempfile,unittest
from datetime import date
from pathlib import Path
source=Path(__file__).resolve().parents[2]/'embed-worker/legal_release.py'
spec=importlib.util.spec_from_file_location('legal_release',source);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class WorkerRelease(unittest.TestCase):
 def test_actual_unready_package_is_rejected(self):
  with self.assertRaisesRegex(RuntimeError,'legal_release_not_ready'):module.assert_legal_release_ready()
 def test_missing_scope_future_and_hash_drift_are_rejected(self):
  root=source.parents[1];out=root/'docs/reports/legal-completion-2026-09-06/refinement/release'
  catalog=json.loads((out/'catalog.next.json').read_text());release=json.loads((out/'release.next.json').read_text())
  release['activationAllowed']=True;release['effectiveDate']='2026-09-01';release['requirements']={k:True for k in module.REQUIRED}
  for key in catalog['current'].values():catalog['documents'][key]['effectiveDate']='2026-09-01'
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)
   def write():
    (p/'catalog.json').write_text(json.dumps(catalog));(p/'release.json').write_text(json.dumps(release))
   write();self.assertEqual(module.assert_legal_release_ready(p,date(2026,9,7)),release)
   del release['requirements']['admin_data_handling'];write()
   with self.assertRaises(RuntimeError):module.assert_legal_release_ready(p,date(2026,9,7))
   release['requirements']['admin_data_handling']=True;write()
   with self.assertRaises(RuntimeError):module.assert_legal_release_ready(p,date(2026,8,31))
   catalog['documents'][catalog['current']['privacy']]['content']['title']='altered';write()
   with self.assertRaises(RuntimeError):module.assert_legal_release_ready(p,date(2026,9,7))
if __name__=='__main__':unittest.main()
