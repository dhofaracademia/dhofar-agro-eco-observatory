import hashlib,json,unittest
from pathlib import Path
class Release(unittest.TestCase):
    def test_current(self):
        root=Path('app/public/data')
        doc=json.loads((root/'latest_release.json').read_text())
        self.assertEqual(doc['sha256'],{f:hashlib.sha256((root/doc['path']/f).read_bytes()).hexdigest() for f in doc['artifacts']})
