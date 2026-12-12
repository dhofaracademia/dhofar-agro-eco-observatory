"""Cross-product consistency, not evidence of contemporary land use."""
from hashlib import sha256
import json
from pathlib import Path

REF = Path(__file__).with_name('reference_maps.json')
OUTPUT = 'validation/external_agreement.json'
MAPS = {'esa-worldcover': ('ESA_WorldCover_10m_2021_v200_N18E051','map',40,2021),
        'io-lulc-annual-v02': ('39Q-2023','data',5,2023)}
ROOT = REF.parents[3]/'app/public/data'


def geometry_id(geom):
    return sha256(json.dumps(geom,sort_keys=True).encode()).hexdigest()


def registry(root):
    return json.loads((root/'aou/aou_registry.json').read_text())['units']


def refresh(read=None):
    """Freeze pixel counts by polygon fingerprint; no remote reads in release CI."""
    import requests
    areas = {u['aou_id']:u['geometry'] for u in registry(ROOT)}
    def fetch(collection, source, band, category):
        from engines.pc_sample import sample
        url = 'https://planetarycomputer.microsoft.com/api/stac/v1/collections/'
        r = requests.get(url+collection+'/items/'+source,timeout=60)
        r.raise_for_status()
        return sample(r.json(),band,areas,category=category)
    refs = {}
    for collection,(source,band,code,year) in MAPS.items():
        records = (read or fetch)(collection,source,band,code)
        refs[collection] = dict(source=source,year=year,code=code,areas={
            geometry_id(areas[k]):dict(crop_fraction=v,valid=n,total=total)
            for k,(v,n,total) in records.items()})
    REF.write_text(json.dumps(refs,indent=2)+'\n')


def compare(units, refs, release_id):
    tables = {key:dict(source=r['source'],year=r['year'],both_positive=0,both_negative=0,
                       map_only=0,unit_only=0,skipped=0) for key,r in refs.items()}
    output = {}
    for u in units:
        cls = u.get('ag_class')
        positive = cls in ('likely','very_likely')
        key = geometry_id(u.get('geometry'))
        values = {}
        for name,r in refs.items():
            row = r['areas'].get(key)
            t = tables[name]
            if not row or (not positive and cls != 'unlikely') or row['crop_fraction']==.5:
                t['skipped'] += 1
                continue
            mapped = row['crop_fraction'] > .5
            t[('both_positive' if positive else 'both_negative') if mapped==positive else
              ('map_only' if mapped else 'unit_only')] += 1
            values[name] = mapped==positive
        output[u['aou_id']] = dict(activity=cls,matches=sum(values.values()),compared=len(values),maps=values)
    for t in tables.values():
        n = len(units)-t['skipped']
        t['n']=n
        if n<30:t['status']='too_few_comparisons'
        else:t['agreement_pct']=round(100*(t['both_positive']+t['both_negative'])/n,2)
    n = sum(v['compared'] for v in output.values())
    result=dict(release_id=release_id,provisional=True,validation='not_validated',evidence='satellite_only',
                tables=tables,units=output,n_comparisons=n,
                benchmark_status='pending')
    if sum(v['compared']>0 for v in output.values())<30:
        result['status']='too_few_comparisons'
    else:
        result['agreement_pct']=round(100*sum(v['matches'] for v in output.values())/n,2)
    return result


def publish(root, rid):
    doc = compare(registry(root),json.loads(REF.read_text()),rid)
    from engines.stability import append
    append(root,doc)
    path = root/OUTPUT
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(doc,indent=2)+'\n')


if __name__ == '__main__':
    import sys
    if '--refresh' in sys.argv:
        refresh()
    publish(ROOT,json.loads((ROOT/'latest_release.json').read_text())['release_id'])
