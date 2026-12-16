import io
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile
from pathlib import Path
SCRIPT=Path(__file__).resolve().parents[1]/'tools/import_gtfs.py'

class BoundedFeedTests(unittest.TestCase):
    def check_reject(self,payload,message):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'fixture.zip';path.write_bytes(payload)
            r=subprocess.run([sys.executable,str(SCRIPT),str(path)],capture_output=True,timeout=4)
            self.assertNotEqual(r.returncode,0)
            self.assertIn(message.encode(),r.stderr)
    def test_compressed_size_limit(self):
        self.check_reject(b'0'*8_000_001,'Compressed feed exceeds size limit')
    def test_entry_limit(self):
        data=io.BytesIO()
        with zipfile.ZipFile(data,'w') as z:
            for i in range(61):z.writestr(f'{i}.txt','')
        self.check_reject(data.getvalue(),'Invalid ZIP entry count')
    def test_duplicate_entry(self):
        data=io.BytesIO()
        with warnings.catch_warnings(),zipfile.ZipFile(data,'w') as z:
            warnings.simplefilter('ignore',UserWarning)
            z.writestr('stops.txt','foo')
            z.writestr('stops.txt','bar')
        self.check_reject(data.getvalue(),'Duplicate ZIP member')
