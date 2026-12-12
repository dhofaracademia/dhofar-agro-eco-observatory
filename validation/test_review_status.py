import json,unittest
from pathlib import Path
class Disclosure(unittest.TestCase):
    def test_pending(self):
        j=json.loads(Path('app/src/i18n/locales/HistoricalContext.json').read_text())
        for lang,term in [('ar','الانتظار'),('en','pending')]:
            self.assertIn(term,j[lang]['review'])
