import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.field_events import events
class Fields(unittest.TestCase):
    def test_confirmation(self):
        from engines.field_events import rapid_drops
        d={'2026-01-01':.7,'2026-01-08':.4}
        self.assertEqual(next(rapid_drops(d))['status'],'needs_next_observation')
        d['2026-01-11']=.6
        self.assertEqual(next(rapid_drops(d))['status'],'rebounded')
        d['2026-01-11']=.35
        self.assertEqual(next(rapid_drops(d))['status'],'confirmed')

    def test_cloud_gap(self):
        years={2022:[.8,.7],2023:[.11,.14],2024:[],2025:[.1,.12]}
        self.assertEqual(len(list(events(years))),1)
        years[2026]=[.12,.11]
        self.assertEqual(list(events(years))[-1],dict(year=2026,event='possible_inactivity'))
        self.assertFalse(list(events({2025:[.8,.1],2026:[]})))

if __name__ == '__main__':
    unittest.main()
