import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from history_store import statistics, reconcile, year_catalog, aggregate, IDS, digest, footprints, ROOT

class History(unittest.TestCase):
    def test_catalog_pages_filter_unpinned_products(self):
        from unittest.mock import Mock
        rows=list(IDS.values())
        pages=[dict(features=[dict(id=rows[0]),dict(id='unlisted')],
                    links=[dict(rel='next',href='https://planetarycomputer.microsoft.com/page2')]),
               dict(features=[dict(id=rows[1])],links=[])]
        def get(*args,**kwargs):
            response=Mock()
            response.json.return_value=pages.pop(0)
            return response
        self.assertEqual(set(year_catalog(2019,get)),set(rows[:2]))

    def test_reference(self):
        from reference_sample import draw
        doc=json.loads((ROOT/'history/sample_units.json').read_text())
        self.assertEqual(draw(),doc)
        self.assertEqual(len(doc['cells']),30)
        for key,g in doc['cells'].items():
            self.assertTrue(key.startswith('REF-'))
            for x,y in g['coordinates'][0]:
                self.assertTrue(53.7<=x<=53.98 and 17.9<=y<=18.15)

    def test_pixels(self):
        import numpy as np
        red=np.array([3,3,3,9,9,9])
        valid=np.arange(6)<5
        row=statistics(red,10-red,red,valid,red>0)
        self.assertEqual(row['green_fraction'],.6)
        self.assertEqual(row['ndvi'],.4)
        row.update(aou_id='007',date='2026-12-08',source='example')
        reconcile([row],[dict(row)])
        with self.assertRaises(ValueError):reconcile([row],[dict(row,ndvi=.83)])
        with self.assertRaises(ValueError):reconcile([row],[])

    def test_months(self):
        rows = aggregate({'2020-01-01':{'a':dict(valid_pixels=100,ndvi=.2,ndmi=.3)},'2020-01-02':{'a':dict(valid_pixels=100,ndvi=.4,ndmi=.5)},
                          '2021-01-01':{'a':dict(valid_pixels=100,ndvi=.1,ndmi=.6)},'2021-01-02':{}})
        self.assertEqual([r['n_obs'] for r in rows],[2,1])
        self.assertEqual(rows[0]['pixel_observations'],200)
        self.assertEqual(rows[0]['ndvi_interval90'],[.2,.4])
        self.assertIsNone(rows[1]['ndvi_interval90'])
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
