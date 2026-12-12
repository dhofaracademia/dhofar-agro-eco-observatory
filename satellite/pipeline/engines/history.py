"""Within-series departures. Never use the activity score or alter the registry."""
from statistics import median


def anomaly(current, prior):
    if len(prior) < 3:
        return None
    center = median(prior)
    mad = median(abs(v-center) for v in prior)
    if mad <= 1e-8:
        return None
    return round((current-center)/mad, 4)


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
        result[index+'_z'] = anomaly(now[index],[series[m][index] for m in years]) if now else None
    z = result['ndvi_z']
    result['change'] = ('insufficient' if z is None else 'greener' if z >= 2
                        else 'less' if z <= -2 else 'usual')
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
            item[name+'_z'] = anomaly(row[name],[p[name] for p in prior]) if row['n_obs']>=2 else None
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


if __name__ == '__main__':
    from pathlib import Path
    import json
    import sys
    root = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[3]/'app/public/data/history'
    doc = json.loads((root/'aou_monthly.json').read_text())
    (root/'baseline.json').write_text(json.dumps(summary(doc),indent=2)+'\n')
