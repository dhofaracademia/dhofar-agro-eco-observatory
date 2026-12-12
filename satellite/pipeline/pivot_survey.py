"""Replay the first three December products for each pilot window on 39QYA."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json
import numpy as np
import requests
from rasterio.transform import from_bounds
from rasterio.warp import transform_bounds,transform_geom
from shapely.geometry import mapping,shape,box
from history_store import IDS,ROOT,STAC,read,BANDS,scl_valid_mask
from run_monitor import WINDOW_BBOX
from engines.pivots import detect

BOUNDS=transform_bounds(4326,32639,*WINDOW_BBOX)
SIZE=(1400,1500)
TRANSFORM=from_bounds(*BOUNDS,*reversed(SIZE))
OUT=ROOT/'events'


def acquire(day):
    r=requests.get(STAC+IDS[day],timeout=60)
    r.raise_for_status()
    item=r.json()
    with ThreadPoolExecutor(4) as pool:
        raw=[v['p'] for v in pool.map(lambda b:read(item,b,{'p':(BOUNDS,SIZE,None)}),BANDS)]
    red,nir,swir=[a.astype('float32')-1000 for a in raw[:3]]
    good=scl_valid_mask(*raw)&(red>0)&(nir>0)&(swir>0)
    out=np.full(red.shape,np.nan,'float32')
    out[good]=(nir[good]-red[good])/(nir[good]+red[good])
    return out


def survey(load=acquire):
    features=[]
    windows={}
    sources={}
    circles=[]
    for year in (2024,2025,2026):
        days=sorted(d for d in IDS if d.startswith(str(year)+'-12-'))[:3]
        sources[year]=[IDS[d] for d in days]
        windows[year]=[load(d) for d in days]
        for circle,c,r in detect(windows[year],TRANSFORM):
            geo=transform_geom(32639,4326,mapping(circle),precision=7)
            if not box(*WINDOW_BBOX).covers(shape(geo)):
                continue
            match=next((i for i,x in enumerate(circles) if x.centroid.distance(circle.centroid)<.45*r),None)
            if match is not None:
                features[match]['properties']['windows'].append(year)
                continue
            circles.append(circle)
            props=dict(id=f'AOU-PV-{len(circles):05d}',windows=[year],radius_m=r,circularity=c,
                       provisional=True,validation='not_validated',evidence='satellite_only')
            features.append(dict(type='Feature',geometry=geo,properties=props))
    OUT.mkdir(parents=True,exist_ok=True)
    doc=dict(type='FeatureCollection',features=features,sources=sources,tile='39QYA',scope='partial_window')
    (OUT/'pivot_candidates.geojson').write_text(json.dumps(doc,separators=(',',':'))+'\n')
    from engines.field_events import publish
    publish(features,windows,TRANSFORM,sources,OUT)
    return features,windows


if __name__=='__main__':
    survey()
