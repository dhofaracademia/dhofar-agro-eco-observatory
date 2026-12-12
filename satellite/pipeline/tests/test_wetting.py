import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from radar import flag_wetting
class Wetting(unittest.TestCase):
    def test_same_track_recent_bare_only(self):
        rows=[dict(id='a',orbit=o,direction='ascending',date=d,vv_db=x) for o,d,x in [
            (1,'2026-12-01',-12),(2,'2026-12-02',-5),(1,'2026-12-11',-9),(1,'2026-12-23',-6)]]
        flag_wetting(rows,{'units':[dict(aou_id='a',observations=[dict(date='2026-12-01',ndvi=.1),dict(date='2026-12-08',ndvi=.13)])]})
        self.assertEqual([r['possible_irrigation'] for r in rows],[None,None,True,None])

if __name__ == '__main__':
    unittest.main()
