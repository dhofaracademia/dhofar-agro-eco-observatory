import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.history import anomaly, describe, first_persistent, monthly_anomalies
class Baseline(unittest.TestCase):
    def test_year_boundary(self):
        rows = [dict(month=m,n_obs=2,ndvi=.5) for m in ('2021-11','2021-12','2022-01')]
        self.assertEqual(first_persistent(rows),2021)
        rows[1]['n_obs']=1
        self.assertIsNone(first_persistent(rows))

    def test_all_months_and_no_future_leakage(self):
        rows=[dict(id='control',month=str(y)+'-12',n_obs=2,ndvi=x,ndmi=-x)
              for y,x in enumerate([.1,.2,.3,.6,.9],2019)]
        result=monthly_anomalies(rows[::-1])
        self.assertIsNone(result[2]['ndvi_prior'])
        self.assertEqual(result[3]['ndvi_prior'],.2)
        self.assertEqual(result[3]['ndmi_change'],'less')
        self.assertNotIn('ndvi_z',result[3])

    def test_archived_comparison_only_on_identical_geometry(self):
        import tempfile
        from engines.history import publish_snapshot
        from engines.consistency import geometry_id
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            (root/'aou').mkdir()
            (root/'history').mkdir()
            units=[dict(aou_id='keep',geometry='original'),dict(aou_id='skip',geometry='changed')]
            (root/'aou/aou_registry.json').write_text(json.dumps(dict(units=units)))
            doc=dict(complete=True,through='2026-12-08',method='x',release_id='old',
                     provisional=True,validation='not_validated',
                     geometry_by_id={k:geometry_id('original') for k in ['keep','skip']},
                     rows=[dict(id=k,month='2026-12',n_obs=1) for k in ['keep','skip']])
            (root/'history/aou_monthly.json').write_text(json.dumps(doc))
            self.assertFalse(publish_snapshot(root,root,'new','2026-12-07'))
            paths=publish_snapshot(root,root,'new','2026-12-09')
            result=json.loads((root/paths[0]).read_text())
            self.assertEqual(list(result['units']),['keep'])
            self.assertEqual(result['snapshot_release_id'],'old')
            self.assertEqual(result['through'],'2026-12-08')
            self.assertEqual(result['units']['keep']['n_obs'],1)

    def test_interval(self):
        from engines.history import comparison
        self.assertEqual(comparison(.6,[.1]*3,'ndvi',[.14,.8])['ndvi_change'],'insufficient')

    def test_guard(self):
        self.assertIsNone(anomaly(.7,[.2,.4]))
        self.assertEqual(anomaly(.2,[.2,.2,.2]),0)
        self.assertAlmostEqual(anomaly(.6,[.1,.2,.3]),.4/.14826)
        from engines.history import comparison
        self.assertEqual(comparison(.6,[.1]*3,'ndvi')['ndvi_change'],'new_signal')

    def test_same_month_only(self):
        rows = [dict(month=m,n_obs=n,ndvi=x,ndmi=-x) for m,n,x in [
            ('2021-12',2,.1),('2022-12',2,.2),('2023-12',2,.3),('2024-01',2,.8),
            ('2024-12',1,.1),('2025-12',2,.6),('2026-12',2,.8)]]
        row = describe(rows,'2025-12')
        self.assertEqual(row['years'],[2021,2022,2023])
        self.assertEqual(row['ndmi_current'],-.6)
        self.assertEqual(row['change'],'greener')
        self.assertEqual(describe(rows,'2023-12')['change'],'insufficient')

if __name__ == '__main__':
    unittest.main()
