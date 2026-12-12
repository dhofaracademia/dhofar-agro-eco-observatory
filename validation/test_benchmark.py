import unittest
from benchmark import assess

class Independent(unittest.TestCase):
    def test_pairs(self):
        self.assertIsNone(assess([])['kappa'])
        rows=[dict(point_id=str(i),lon=53.8,lat=18+i/1000,annotator_id=a,independent='yes',
                   imagery='https://example.org/fixture',imagery_date='2026-01-01',
                   license='fixture',label=label)
              for i,label in enumerate(['pivot','desert']) for a in ['a','b']]
        self.assertEqual(assess(rows)['kappa'],1)
        self.assertEqual(assess(rows)['status'],'pending')
        with self.assertRaises(ValueError):assess(rows+rows[:1])
