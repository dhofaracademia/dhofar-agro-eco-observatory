"""Fixed geographic strata. No vegetation or registry data influence the draw."""
import json
import random
from pathlib import Path

def draw(seed=20261212):
    rng=random.Random(seed)
    cells={}
    # 5 columns x 6 rows across the analysis window. Central coordinates
    # uniform within the stratum, with a buffer for the full rectangle.
    for i in range(30):
        x=53.70+(i%5)*.056+rng.uniform(.0025,.0535)
        y=17.90+(i//5)*(.25/6)+rng.uniform(.0025,.25/6-.0025)
        ring=[[round(x+dx*.002,7),round(y+dy*.002,7)] for dx,dy in
              [(-1,-1),(1,-1),(1,1),(-1,1),(-1,-1)]]
        cells[f'REF-{i+1:02}']=dict(type='Polygon',coordinates=[ring])
    return dict(seed=seed,method='uniform_buffered_center_per_5x6_stratum_WGS84',
                bbox=[53.7,17.9,53.98,18.15],cells=cells,
                coverage='39QYA_only_missing_outside_tile',provisional=True,validation='not_validated')

if __name__=='__main__':
    path=Path(__file__).resolve().parents[2]/'app/public/data/history/sample_units.json'
    path.write_text(json.dumps(draw(),indent=2)+'\n')
