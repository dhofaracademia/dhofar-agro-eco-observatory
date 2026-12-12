import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.stability import stability, score
class Stability(unittest.TestCase):
    def test_removing_latest_and_boundary(self):
        rows=[dict(date='2026-12-0'+str(i),ndvi=.1,ndmi=-.2) for i in range(1,5)]
        rows.append(dict(date='2026-12-05',ndvi=.85,ndmi=.5))
        self.assertIsNone(stability(rows[:2],'unlikely')['flip_rate'])
        self.assertIsNone(stability(rows,'unlikely')['flip_rate'])
        self.assertIsNone(stability(rows,'unassessable')['flip_rate'])
        result=stability(rows+[rows[-1]],score(rows))
        self.assertEqual(result['flip_rate'],.2)
        self.assertFalse(result['unstable'])
        self.assertTrue(stability(rows[1:],score(rows[1:]))['unstable'])

if __name__ == '__main__':
    unittest.main()
