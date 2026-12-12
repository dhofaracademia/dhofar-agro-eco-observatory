import unittest
from datetime import datetime,timezone
from validation.stale import stale
class Check(unittest.TestCase):
    def test_boundary(self):
        now=datetime(2026,12,12,tzinfo=timezone.utc)
        self.assertTrue(stale('2026-12-09T00:00:00Z',now))
        self.assertFalse(stale('2026-12-09T00:00:01Z',now))
