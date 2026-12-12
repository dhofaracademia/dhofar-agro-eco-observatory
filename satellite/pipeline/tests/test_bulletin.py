import sys, unittest
from datetime import date
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from bulletin import counts

class Bulletin(unittest.TestCase):
    def test_gaps_do_not_mean_stable(self):
        registry={'units':[dict(aou_id='a',first_seen_date='2026-12-05')]}
        rows=[dict(date=d,ndvi=x,series_scope='aou_members_aggregate',
                   assessability='assessable',observation_role='current_observation',
                   valid_area_fraction=.8,tile='39QYA') for d,x in
              [('2026-11-15',.3),('2026-11-20',.3),('2026-12-03',.34),('2026-12-08',.34)]]
        def compute():
            return counts({'units':[dict(aou_id='a',observations=rows)]},registry,date(2026,12,8))
        self.assertEqual(compute(),dict(new=1,green=1,down=0,gap=0))
        rows[-1]['tile']='other'
        self.assertEqual(compute(),dict(last='2026-12-08',recent=True))

        rows.clear()
        self.assertEqual(compute(),dict(last=None,recent=False))

if __name__=='__main__':unittest.main()
