"""Within-series departures. Never use the activity score or alter the registry."""
from statistics import median


def anomaly(current, prior):
    if len(prior) < 3:
        return None
    center = median(prior)
    mad = median(abs(v-center) for v in prior)
    return (current-center)/max(1.4826*mad,.03)


def comparison(current, prior, index, bounds=None):
    z = anomaly(current,prior) if current is not None else None
    change = ('insufficient' if z is None else 'greener' if z>=2
              else 'less' if z<=-2 else 'usual')
    if index=='ndvi' and change=='greener' and max(prior)<.15 and current>=.4:
        change='new_signal'
    if bounds and change!='insufficient':
        low,high=[anomaly(x,prior) for x in bounds]
        if change=='new_signal' and bounds[0]<.4: change='insufficient'
        elif change in ('greener','new_signal') and low<2: change='insufficient'
        elif change=='less' and high>-2: change='insufficient'
        elif change=='usual' and (low<=-2 or high>=2): change='insufficient'
    return {index+'_prior':median(prior) if len(prior)>=3 else None,
            index+'_current':current,index+'_change':change}


def first_persistent(rows):
    # Three consecutive qualifying months, not a lone bright observation.
    months = {12*int(r['month'][:4])+int(r['month'][5:])-1 for r in rows
              if r['n_obs'] >= 2 and r['ndvi'] >= .4}
    return next((m//12 for m in sorted(months) if {m+1,m+2} <= months), None)


def describe(rows, month):
    # One median per calendar year, at least two clear dates per median.
    series = {r['month']: r for r in rows if r['n_obs'] >= 2}
    years = sorted(m for m in series if m < month and m[5:] == month[5:])
    now = series.get(month)
    result = dict(first_persistent=first_persistent([r for r in rows if r['month'] <= month]),
                  years=[int(m[:4]) for m in years], n_obs=next((r['n_obs'] for r in rows if r['month']==month),0))
    for index in ('ndvi','ndmi'):
        result.update(comparison(now[index] if now else None,[series[m][index] for m in years],index,
                                 now.get(index+'_interval90') if now else None))
        result[index+'_interval90']=now.get(index+'_interval90') if now else None
    result['pixel_observations']=series.get(month,{}).get('pixel_observations')
    latest=next((r for r in rows if r['month']==month),{})
    for key in ('last_date','last_green_fraction','last_valid_pixels','footprint_pixels'):
        result[key]=latest.get(key)
    result['change']=result['ndvi_change']
    return result


def monthly_anomalies(rows):
    from collections import defaultdict
    previous = defaultdict(list)
    output = []
    for row in sorted(rows, key=lambda r:(r['id'],r['month'])):
        key = (row['id'], row['month'][5:])
        prior = previous[key]
        item = row | {'n_prior_years': len(prior)}
        for name in ('ndvi','ndmi'):
            item.update(comparison(row[name] if row['n_obs']>=2 else None,[p[name] for p in prior],name,row.get(name+'_interval90')))
        output.append(item)
        if row['n_obs'] >= 2:
            prior.append(row)
    return output


def summary(doc):
    from collections import defaultdict
    units = defaultdict(list)
    for row in doc['rows']:
        units[row['id']].append(row)
    month = doc['through'][:7]
    return {k:doc[k] for k in ('release_id','method','through','complete','provisional','validation')} | {
        'units': {key:describe(rows,month) for key,rows in units.items()} if doc['complete'] else {}}


def publish_snapshot(source, stage, rid, latest_date):
    """Reference the dated snapshot only for unchanged shapes; never redate observations."""
    import json
    from .consistency import geometry_id, registry
    relative = 'history/baseline.json'
    path = source/'history/aou_monthly.json'
    if not path.exists():
        return []
    doc = json.loads(path.read_text())
    if not doc.get('complete') or doc['through'] > latest_date:
        return []
    shapes = doc.get('geometry_by_id',{})
    allowed = {u['aou_id'] for u in registry(stage)
               if geometry_id(u['geometry']) == shapes.get(u['aou_id'])}
    report = summary(doc)
    report.update(snapshot_release_id=doc['release_id'],release_id=rid)
    report['units'] = {k:v for k,v in report['units'].items() if k in allowed}
    dest = stage/relative
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(json.dumps(report,indent=2))
    return [relative]


if __name__ == '__main__':
    from pathlib import Path
    import json
    import sys
    root = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[3]/'app/public/data/history'
    doc = json.loads((root/'aou_monthly.json').read_text())
    (root/'baseline.json').write_text(json.dumps(summary(doc),indent=2)+'\n')
