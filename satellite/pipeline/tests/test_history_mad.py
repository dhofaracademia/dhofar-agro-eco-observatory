import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.history import anomaly, describe
class Baseline(unittest.TestCase):
    def test_guard(self):
        self.assertIsNone(anomaly(.7,[.2,.4]))
        self.assertIsNone(anomaly(.7,[.2,.2,.2]))
        self.assertEqual(anomaly(.6,[.1,.2,.3]),4)

    def test_same_month_only(self):
        rows = [dict(month=m,n_obs=n,ndvi=x,ndmi=-x) for m,n,x in [
            ('2021-12',2,.1),('2022-12',2,.2),('2023-12',2,.3),('2024-01',2,.8),
            ('2024-12',1,.1),('2025-12',2,.6),('2026-12',2,.8)]]
        row = describe(rows,'2025-12')
        self.assertEqual(row['years'],[2021,2022,2023])
        self.assertEqual(row['ndmi_z'],-4)
        self.assertEqual(row['change'],'greener')
        self.assertEqual(describe(rows,'2023-12')['change'],'insufficient')

if __name__ == '__main__':
    unittest.main()
