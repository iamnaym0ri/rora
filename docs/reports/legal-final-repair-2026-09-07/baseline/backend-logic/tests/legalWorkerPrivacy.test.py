"""Exercise the real formatter class without importing any worker/provider code."""
import ast,json,logging,uuid,unittest
from datetime import date,datetime
from pathlib import Path
source=Path(__file__).resolve().parents[2]/'embed-worker/rora_embed_worker.py'
node=next(n for n in ast.parse(source.read_text()).body if isinstance(n,ast.ClassDef) and n.name=='JsonFormatter')
namespace={'json':json,'logging':logging,'uuid':uuid,'date':date,'datetime':datetime}
exec(compile(ast.Module(body=[node],type_ignores=[]),str(source),'exec'),namespace)
class WorkerPrivacy(unittest.TestCase):
 def test_exception_and_nested_payload_do_not_reach_sink(self):
  try:raise ValueError('SECRET SQL VALUE')
  except ValueError as error:
   record=logging.LogRecord('test',logging.ERROR,'fixture',1,'Job processing failed',(),(type(error),error,error.__traceback__))
  record.extra={'job_id':42,'error':'SECRET SQL VALUE','nested':{'token':'SECRET TOKEN','payload':{'caption':'PRIVATE CONTENT'},'count':3}}
  result=namespace['JsonFormatter']().format(record)
  self.assertNotIn('SECRET',result);self.assertNotIn('PRIVATE',result)
  self.assertEqual(json.loads(result)['error_type'],'ValueError');self.assertEqual(json.loads(result)['job_id'],42)
if __name__=='__main__':unittest.main()
