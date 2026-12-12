"""The live series starts on the first monitoring date. Earlier scenes remain historical."""
from collections import defaultdict
import json
import hashlib
import pyarrow as pa
import pyarrow.parquet as pq
from history_store import ROOT, IDS, STAC, grids, footprints, sample, digest, requests
from engines.ag_probability import agricultural_probability
from engines.observation_integrity import ledger_persistence_feature

START = '2026-08-17'
DAILY = 'history/daily.parquet'
LEDGER = 'aou/aou_observations.json'
REG = 'aou/aou_registry.json'
GEO = 'aou/aou_registry.geojson'
METHOD = 'SCL45-native10-v2'


def read(path):
    return json.loads(path.read_text())


def write(path, doc):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(doc,separators=(',',':'),allow_nan=False)+'\n')


def detach_grid(stage, rid):
    # A 500 m cell has its own independent statistic, never an AOU identifier.
    path = stage/'latest_alerts.geojson'
    doc = read(path)
    for feature in doc['features']:
        props = feature['properties']
        props['release_id'] = rid
        for field in ('aou_id','aggregate_id','aou_date_aggregate'):
            props.pop(field,None)
    write(path,doc)


def extend(source, stage, scenes, through):
    """Never replace a pinned observation with a different tile or a coarse grid value."""
    shapes = footprints(source)
    if digest([shapes,METHOD]) != read(source/'history/aou_monthly.json')['method']:
        raise ValueError('Footprints changed: replay required before release')
    table = pq.read_table(source/DAILY)
    rows = table.to_pylist()
    known = {r['date']:r['source'] for r in rows}
    for scene in sorted(scenes,key=lambda s:s['date']):
        day, product = scene['date'],scene['product_id']
        if day > through or day <= max(IDS) or scene['tile'] != '39QYA':
            continue
        if day in known:
            if known[day] != product:
                raise ValueError('Conflicting product on '+day)
            continue
        response = requests.get(STAC+product,timeout=60)
        response.raise_for_status()
        item = response.json()
        if item['id'] != product or item['properties']['datetime'][:10] != day or '_T39QYA_' not in product:
            raise ValueError('Incorrect source scene')
        values = sample(item,grids(shapes))
        rows.extend(dict(aou_id=k,date=day,source=product,**v) for k,v in values.items())
        known[day] = product
    (stage/'history').mkdir(exist_ok=True)
    if len(rows) == table.num_rows:
        (stage/DAILY).write_bytes((source/DAILY).read_bytes())
    else:
        pq.write_table(pa.Table.from_pylist(rows,schema=table.schema),stage/DAILY)
    return rows


def build(source, stage, rid, through, scenes):
    rows = extend(source,stage,scenes,through)
    registry = read(source/REG)
    grouped = defaultdict(list)
    for row in sorted(rows,key=lambda r:r['date']):
        if START <= row['date'] <= through:
            grouped[row['aou_id']].append(row)
    ledger, features = [], []
    for unit in registry['units']:
        key = unit['aou_id']
        series = []
        for raw in grouped[key]:
            day = raw['date']
            persistence,n,above = ledger_persistence_feature(series+[raw])
            score = agricultural_probability(ndvi=raw['ndvi'],ndmi=raw['ndmi'],month=int(day[5:7]),
                                             n_clear_dates=n,n_dates_above_bare=above)
            fraction = raw['valid_pixels']/raw['footprint_pixels']
            series.append(dict(raw,product_id=raw['source'],series_scope='aou_pixel_median',
                assessability='assessable',clear_fraction=fraction,valid_area_fraction=fraction,
                observation_role='current_observation' if day==through else 'historical_observation',
                aggregate_id=f'{key}|{day}|{rid}',area_ha_est=unit['area_ha_est'],
                persistence_feature=persistence,n_dates_above_bare=above,
                **{k:score[k] for k in ('ag_class','agricultural_probability','persistence_status')}))
        if not series:
            raise ValueError('No usable observations for '+key)
        last = series[-1]
        last['ag_evidence'] = score['ag_evidence']
        ledger.append(dict(aou_id=key,n_clear_dates=len(series),observations=series))
        stable = {k:unit[k] for k in ('aou_id','geometry','previous_ids','region','centroid_lon','centroid_lat','area_ha_est')}
        unit.clear()
        unit.update(stable)
        unit.update(last,first_seen_date=series[0]['date'],last_seen_date=last['date'],
                    last_good_date=last['date'],last_good_ndvi=last['ndvi'],last_good_ndmi=last['ndmi'],
                    active=True,n_clear_dates=len(series),refresh_status='refreshed',
                    current_detection='detected',aou_not_official_farm=True,release_id=rid,run_id=rid,
                    najd_model_validation='not_validated',geometry_kind='registry_polygon')
        if last['date'] != through:
            unit.update(assessability='unassessable',observation_role='retained_last_good',
                        refresh_status='retained_last_good',current_detection='not_detected',
                        ag_class='unassessable',ag_evidence=None,agricultural_probability=None)
        features.append(dict(type='Feature',geometry=unit['geometry'],
                             properties={k:v for k,v in unit.items() if k!='geometry'}))
    meta = dict(release_id=rid,run_id=rid,method=METHOD,through=through,live_from=START,
                validation='not_validated',provisional=True)
    write(stage/LEDGER,dict(meta,units=ledger))
    write(stage/REG,dict(meta,type='aou_registry',units=registry['units']))
    write(stage/GEO,dict(meta,type='FeatureCollection',features=features))
    check(stage)
    return grouped


def check(root):
    doc = read(root/LEDGER)
    registry = read(root/REG)
    units = {u['aou_id']:u for u in registry['units']}
    if not units or len(units)!=len(registry['units']) or doc['method']!=METHOD:
        raise ValueError('Bad registry or method')
    geo = read(root/GEO)
    if len(geo['features']) != len(units):
        raise ValueError('Registry feature count mismatch')
    for feature in geo['features']:
        props = feature['properties']
        unit = units[props['aou_id']]
        if props != {k:v for k,v in unit.items() if k!='geometry'} or feature['geometry']!=unit['geometry']:
            raise ValueError('Map and registry disagree')
    expected = {}
    for row in pq.read_table(root/DAILY).to_pylist():
        key = row['aou_id'],row['date']
        if key[0] not in units or key[1]<START:
            continue
        if key in expected or key[1]>doc['through']:
            raise ValueError(f'Duplicate or future date {key}')
        expected[key] = row
    seen = set()
    for u in doc['units']:
        aid = u['aou_id']
        if u['n_clear_dates']!=len(u['observations']):
            raise ValueError('Incorrect clear count')
        for row in u['observations']:
            key = aid,row['date']
            if key in seen or key not in expected:
                raise ValueError(f'Duplicate or unexpected observation {key}')
            seen.add(key)
            for field,value in expected[key].items():
                if row.get(field)!=value:
                    raise ValueError(f'{key} {field}: ledger={row.get(field)} archive={value}')
            if row['product_id']!=row['source'] or row['source']!=IDS.get(key[1],row['source']):
                raise ValueError(f'Incorrect product {key}')
        latest = max(u['observations'],key=lambda r:r['date'])
        for field in ('date','ndvi','ndmi','valid_pixels','green_fraction'):
            if latest[field]!=units[aid][field]:
                raise ValueError(f'Registry mismatch {aid} {field}')
    if not seen or seen!=expected.keys() or {k[0] for k in seen}!=units.keys():
        raise ValueError('Missing canonical rows')


def check_published(root=ROOT):
    pointer = read(root/'latest_release.json')
    rid = pointer['release_id']
    if pointer['path']!='releases/'+rid or (root/'CURRENT').read_text().strip()!=rid:
        raise ValueError('Wrong current pointer')
    pinned = root/pointer['path']
    for rel in (REG,GEO,LEDGER,DAILY):
        data = (pinned/rel).read_bytes()
        if data!=(root/rel).read_bytes() or hashlib.sha256(data).hexdigest()!=pointer['sha256'][rel]:
            raise ValueError('Published file mismatch: '+rel)
        if rel!=DAILY and read(pinned/rel)['release_id']!=rid:
            raise ValueError('Release mismatch')
    if digest([footprints(root),METHOD])!=read(root/'history/aou_monthly.json')['method']:
        raise ValueError('Unreplayed registry change')
    check(pinned)


if __name__ == '__main__':
    check_published()
