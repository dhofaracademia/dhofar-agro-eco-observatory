from tempfile import TemporaryDirectory
from pathlib import Path
import unittest
from validation.log_release import record
class Log(unittest.TestCase):
    def test_idempotent(self):
        with TemporaryDirectory() as d:
            p=Path(d)/'log'
            p.touch()
            for rid in ('a','a','b'):record(p,rid)
            self.assertEqual(len(p.read_text().splitlines()),2)
