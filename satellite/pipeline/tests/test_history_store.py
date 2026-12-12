import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from history_store import aggregate, IDS, digest, footprints, ROOT

class History(unittest.TestCase):
    def test_months(self):
        rows = aggregate({'2020-01-01':{'a':[.2,.3]},'2020-01-02':{'a':[.4,.5]},
                          '2021-01-01':{'a':[.1,.6]},'2021-01-02':{}})
        self.assertEqual([r['n_obs'] for r in rows],[2,1])
        self.assertAlmostEqual(rows[0]['ndvi'],.3)
        self.assertAlmostEqual(rows[0]['ndmi'],.4)
        self.assertNotEqual(digest({'g':1}),digest({'g':2}))

    def test_frozen_products(self):
        self.assertEqual(set(range(2019,2027)),{int(d[:4]) for d in IDS})
        for d, uid in IDS.items():
            self.assertIn('_T39QYA_',uid)
            self.assertIn(d.replace('-','')+'T',uid)
        self.assertTrue(any(not k.startswith('AOU-') for k in footprints(ROOT)))

if __name__ == '__main__':
    unittest.main()
