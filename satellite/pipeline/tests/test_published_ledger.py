"""Offline CI reads exactly the release paths used by the browser, including the daily archive."""
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import numpy as np
import rasterio
from canonical import ROOT, DAILY, LEDGER, REG, GEO, check, check_published, read, write
from history_store import statistics, footprints, grids

class PublishedLedger(unittest.TestCase):
    def test_browser_release_and_public_mirrors(self):
        check_published()

    def test_prior_mismatch_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            for rel in (REG,GEO,DAILY):
                (stage/rel).parent.mkdir(exist_ok=True)
                (stage/rel).symlink_to(ROOT/rel)
            ledger = read(ROOT/LEDGER)
            row = next(r for u in ledger['units'] for r in u['observations']
                       if r['aou_id']=='AOU-NJ-000007' and r['date']=='2026-12-08')
            row['ndvi'] = .2517
            write(stage/LEDGER,ledger)
            with self.assertRaisesRegex(ValueError,'ndvi'):
                check(stage)

    def test_evidence_pixels_match_published_row(self):
        unit = 'AOU-NJ-000007'
        dest = ROOT.parent/'evidence'/(unit+'-2026-12-08')
        with rasterio.open(dest/'pixels.tif') as ds:
            self.assertEqual(ds.crs.to_epsg(),32639)
            self.assertEqual(ds.res,(10,10))
            red,_,_,nir,swir,scl,mask = ds.read()
            bounds,_,inside = grids({unit:footprints(ROOT)[unit]})[unit]
            self.assertEqual(ds.xy(30,30,offset='ul'),(bounds[0],bounds[3]))
            np.testing.assert_array_equal(mask,np.pad(inside,30))
        red,nir,swir = [a.astype(float)*.0001-.1 for a in (red,nir,swir)]
        valid = (mask==1)&np.isin(scl,[4,5])&(nir>0)&(red>0)&(swir>0)
        values = statistics(red,nir,swir,valid,mask)
        row = next(r for u in read(ROOT/LEDGER)['units'] for r in u['observations']
                   if r['aou_id']==unit and r['date']=='2026-12-08')
        for field,value in values.items():
            self.assertEqual(row[field],value)
            self.assertEqual(read(dest/'measurement.json')[field],value)
        self.assertEqual(values['green_pixels'],2225)
        self.assertEqual(values['ndvi'],.823074)

if __name__=='__main__':
    unittest.main()
