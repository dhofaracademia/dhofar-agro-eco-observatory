"""Leave one distinct observation date out, including the latest."""
import json
from .ag_probability import agricultural_probability
from .observation_integrity import ledger_persistence_feature


def score(rows):
    last = rows[-1]
    evidence = last.get('ag_evidence') or {}
    raw = evidence.get('inputs',{})
    _,n,above = ledger_persistence_feature(rows)
    swir = (evidence.get('features',{}).get('swir')
            if evidence.get('sources',{}).get('swir')=='band_derived_swir' else None)
    result = agricultural_probability(ndvi=raw.get('ndvi',last['ndvi']),
        ndmi=raw.get('ndmi',last['ndmi']),month=int(last['date'][5:7]),
        swir_feature=swir,n_clear_dates=n,n_dates_above_bare=above)
    return result['ag_class']


def stability(observations, current):
    by_day = {o['date']:o for o in observations if o.get('ndvi') is not None
              and o.get('ndmi') is not None and o.get('ag_class')!='unassessable'}
    rows = [by_day[d] for d in sorted(by_day)]
    n = len(rows)
    result = dict(n_dates=n,flip_rate=None,unstable=None)
    if n < 3 or current not in ('unlikely','possible','likely','very_likely'):
        return result
    if score(rows) != current:
        return result | {'reason':'baseline_mismatch'}
    flips = sum(score(rows[:i]+rows[i+1:]) != current for i in range(n))
    return result | dict(flips=flips,flip_rate=round(flips/n,6),unstable=flips/n > .2)


def append(root,doc):
    ledger = json.loads((root/'aou/aou_observations.json').read_text())
    observations = {u['aou_id']:u['observations'] for u in ledger['units']}
    for key,row in doc['units'].items():
        row['stability'] = stability(observations.get(key,[]),row['activity'])
