"""Replay pinned Planetary Computer scenes against immutable, hashed footprints."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import numpy as np
import planetary_computer as pc
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import transform_geom
from rasterio.windows import from_bounds
import requests
import math

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / 'app/public/data'
IDS = json.loads((HERE / 'history_ids.json').read_text())
STAC = 'https://planetarycomputer.microsoft.com/api/stac/v1/collections/sentinel-2-l2a/items/'
BANDS = ('B04','B08','B11','SCL')


def footprints(root):
    units = json.loads((root / 'aou/aou_registry.json').read_text())['units']
    controls = json.loads((HERE / 'engines/najd_controls.geojson').read_text())['features']
    reference=json.loads((root/'history/sample_units.json').read_text())['cells']
    return {**reference,**{u['aou_id']: u['geometry'] for u in units},
            **{f['properties']['id']: f['geometry'] for f in controls}}


def digest(obj):
    return sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()


def read(item, band, polygons):
    asset = item['assets'][band]
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT=45,
                      GDAL_HTTP_MAX_RETRY=1), rasterio.open(pc.sign(asset['href'])) as ds:
        if ds.crs.to_epsg() != 32639:
            raise ValueError('Unexpected tile CRS')
        out = {}
        for key, (bounds, size, _) in polygons.items():
            window = from_bounds(*bounds, transform=ds.transform)
            out[key] = ds.read(1, window=window, out_shape=size, boundless=True, fill_value=0)
    return out


def grids(geoms):
    from shapely.geometry import shape
    from affine import Affine
    result = {}
    for key, geom in geoms.items():
        poly = shape(transform_geom(4326,32639,geom))
        x,y,r,t = poly.bounds
        x,y = (math.floor(v/10)*10 for v in (x,y))
        r,t = (math.ceil(v/10)*10 for v in (r,t))
        w,h = max(1, round((r-x)/10)), max(1, round((t-y)/10))
        affine = Affine((r-x)/w,0,x,0,-(t-y)/h,t)
        result[key] = ((x,y,r,t),(h,w),geometry_mask([poly],(h,w),affine,invert=True))
    return result


def sample(item, polygons):
    with ThreadPoolExecutor(4) as pool:
        bands = list(pool.map(lambda b: read(item,b,polygons), BANDS))
    offsets = []
    for band in BANDS[:3]:
        meta = item['assets'][band].get('raster:bands',[{}])[0]
        offsets.append((meta.get('scale',.0001),meta.get('offset',
                        -.1 if float(item['properties']['s2:processing_baseline']) >= 4 else 0)))
    rows = {}
    for key, (_,_,inside) in polygons.items():
        raw = [b[key] for b in bands]
        mask = inside & np.isin(raw[3],[4,5])
        red,nir,swir = [a.astype(float)*scale+offset for a,(scale,offset) in zip(raw,offsets)]
        mask &= (red>0)&(nir>0)&(swir>0)
        if mask.sum() < max(50,.5*inside.sum()):
            continue
        rows[key] = statistics(red,nir,swir,mask,inside)
    return rows


def statistics(red,nir,swir,mask,inside):
    result=dict(valid_pixels=int(mask.sum()),footprint_pixels=int(inside.sum()),tile='39QYA')
    for name,b in [('ndvi',red),('ndmi',swir)]:
        values=(nir[mask]-b[mask])/(nir[mask]+b[mask])
        q1,m,q3=np.percentile(values,[25,50,75])
        result[name]=round(float(m),6)
        result[name+'_iqr']=round(float(q3-q1),6)
        if name=='ndvi':
            result['green_pixels']=int((values>=.4).sum())
            result['green_fraction']=round(result['green_pixels']/result['valid_pixels'],6)
    return result


def reconcile(ledger,archive):
    def index(rows):
        out={}
        for r in rows:
            k=r['aou_id'],r['date']
            if k in out: raise ValueError('Duplicate observation')
            out[k]=r
        return out
    a,b=index(ledger),index(archive)
    if not a or a.keys()!=b.keys(): raise ValueError('Missing observation')
    for k,r in a.items():
        other=b[k]
        for field in ('ndvi','ndmi'):
            if not abs(r[field]-other[field])<=.0200000001:
                raise ValueError(f'{k}: {field} mismatch')
        for field in ('tile','valid_pixels','footprint_pixels','green_pixels','source'):
            if r[field]!=other[field]:raise ValueError(f'{k}: {field} mismatch')


def interval(values):
    if len(values)<2:return None
    rng=np.random.default_rng(20261212)
    medians=np.median(rng.choice(values,(2000,len(values))),axis=1)
    return np.quantile(medians,[.05,.95]).round(6).tolist()


def aggregate(records):
    from collections import defaultdict
    groups=defaultdict(list)
    for day in sorted(records):
        for key,item in records[day].items():
            groups[key,day[:7]].append(item)
    result=[]
    for (key,month),items in sorted(groups.items()):
        row=dict(id=key,month=month,n_obs=len(items),
                 last_date=max(d for d in records if d[:7]==month and key in records[d]),
                 last_green_fraction=items[-1].get('green_fraction'),
                 last_valid_pixels=items[-1].get('valid_pixels'),
                 footprint_pixels=items[-1].get('footprint_pixels'),
                 pixel_observations=sum(r['valid_pixels'] for r in items))
        for name in ('ndvi','ndmi'):
            values=[r[name] for r in items]
            row[name]=median(values)
            row[name+'_interval90']=interval(values)
        result.append(row)
    return result


def year_catalog(year, fetch=requests.get):
    from urllib.parse import urlparse
    year=int(year)
    endpoint='https://planetarycomputer.microsoft.com/api/stac/v1/search'
    params=dict(collections='sentinel-2-l2a',bbox='53.7,17.9,53.98,18.15',limit=100,
                datetime=f'{year}-01-01T00:00:00Z/{year}-12-31T23:59:59Z')
    result={}
    selected={v for k,v in IDS.items() if k.startswith(str(year))}
    seen=set()
    while endpoint:
        if endpoint in seen or urlparse(endpoint).hostname!='planetarycomputer.microsoft.com' or not endpoint.startswith('https://'):
            raise ValueError('Invalid STAC pagination')
        seen.add(endpoint)
        response=fetch(endpoint,params=params,timeout=90)
        response.raise_for_status()
        doc=response.json()
        result.update((f['id'],f) for f in doc['features'] if f['id'] in selected)
        params=None
        endpoint=next((link['href'] for link in doc['links'] if link['rel']=='next'),None)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,required=True)
    parser.add_argument('--catalog',type=Path)
    parser.add_argument('--year')
    parser.add_argument('--require-complete',action='store_true')
    parser.add_argument('--limit',type=int)
    parser.add_argument('--export',type=Path)
    parser.add_argument('--month',help='Restrict snapshot to one calendar month, e.g. 12')
    args=parser.parse_args()
    geoms=footprints(ROOT)
    polygons=grids(geoms)
    key=digest([geoms,'SCL45-native10-v2'])
    cache=args.cache/key
    cache.mkdir(parents=True,exist_ok=True)
    scope=[d for d in IDS if not args.month or d[5:7]==args.month]
    selected=[d for d in scope if not args.year or d.startswith(args.year)]
    def path(day):
        return cache/(IDS[day]+'.json')
    if args.export:
        import pyarrow as pa
        import pyarrow.parquet as pq
        records={d:json.loads(path(d).read_text()) for d in scope if path(d).exists()}
        if not records:
            raise ValueError('No observations collected')
        if args.require_complete and len(records)!=len(scope):
            raise ValueError('Incomplete historical replay')
        daily=[dict(aou_id=k,date=d,source=IDS[d],**v) for d,day in records.items() for k,v in day.items()]
        ledger=[dict(aou_id=k,observations=[r for r in daily if r['aou_id']==k]) for k in sorted(geoms)]
        rows=aggregate(records)
        from engines.history import monthly_anomalies
        rows=monthly_anomalies(rows)
        doc=dict(geometry_hash=digest(geoms),geometry_by_id={k:digest(v) for k,v in geoms.items()},
                 method=key,processed=list(records),expected=len(scope),through=max(records),complete=len(records)==len(scope),
                 release_id=json.loads((ROOT/'history/aou_monthly.json').read_text())['release_id'],
                 source_ids=[IDS[d] for d in records],rows=rows,provisional=True,validation='not_validated')
        out=args.export/digest(doc)
        out.mkdir(parents=True,exist_ok=False)
        pq.write_table(pa.Table.from_pylist(daily),out/'daily.parquet')
        (out/'ledger.json').write_text(json.dumps(ledger))
        reconcile([r for u in json.loads((out/'ledger.json').read_text()) for r in u['observations']],
                  pq.read_table(out/'daily.parquet').to_pylist())
        pq.write_table(pa.Table.from_pylist(rows),out/'aou_monthly.parquet')
        (out/'aou_monthly.json').write_text(json.dumps(doc,separators=(',',':')))
        print(out,len(records),len(rows))
        return
    items={}
    if args.catalog:
        for file in args.catalog.glob('s2????.json'):
            for item in json.loads(file.read_text()):
                items[item['id']]=item
    else:
        for year in sorted({d[:4] for d in selected[:args.limit] if not path(d).exists()}):
            try:
                items.update(year_catalog(year))
            except requests.HTTPError as exc:
                raise SystemExit(f'STAC catalog HTTP {exc.response.status_code}; retry later') from None
    def acquire(day):
        if path(day).exists():return True
        try:
            item=items.get(IDS[day])
            if not item:
                res=requests.get(STAC+IDS[day],timeout=60)
                res.raise_for_status()
                item=res.json()
            if item['id']!=IDS[day] or item['properties']['datetime'][:10]!=day or '_T39QYA_' not in item['id']:
                raise ValueError('Wrong scene')
            values=sample(item,polygons)
            from uuid import uuid4
            tmp=path(day).with_suffix('.'+uuid4().hex+'.tmp')
            tmp.write_text(json.dumps(values))
            tmp.replace(path(day))
            print(day,len(values),flush=True)
            return True
        except Exception as exc:
            print(day,type(exc).__name__,getattr(getattr(exc,'response',None),'status_code',''),flush=True)
            return False
    selected=sorted(selected,key=lambda d:(d[5:7]!='12',abs(int(d[8:])-8),-int(d[:4])))
    with ThreadPoolExecutor(3) as pool:
        success=list(pool.map(acquire,selected[:args.limit]))
    if not all(success):
        raise SystemExit('Incomplete collection; rerun with the same cache')


if __name__ == '__main__':
    main()
