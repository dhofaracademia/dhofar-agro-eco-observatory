"""Independent annotation intake. No ground truth is inferred from the model."""
from collections import Counter,defaultdict
from datetime import date

STRATA={'pivot','other_cropland','fallow','desert','settlement'}

def assess(rows):
    points=defaultdict(dict)
    coordinates={}
    reviewers=set()
    for r in rows:
        pid=r['point_id']
        who=r['annotator_id'].strip()
        xy=float(r['lon']),float(r['lat'])
        if not (53.7<=xy[0]<=53.98 and 17.9<=xy[1]<=18.15):
            raise ValueError('Outside sampling frame')
        if not who or not pid or who in points[pid] or r['independent']!='yes':
            raise ValueError('Independent, unique labels required')
        if r['label'] not in STRATA or not r['license'] or not r['imagery'].startswith('https://'):
            raise ValueError('Missing label or evidence')
        date.fromisoformat(r['imagery_date'])
        if coordinates.setdefault(pid,xy)!=xy:raise ValueError('Point moved')
        points[pid][who]=r['label']
        reviewers.add(who)
    n=len(points)
    if len(set(coordinates.values()))!=n:raise ValueError('Repeated coordinates')
    if not n or len(reviewers)!=2 or any(len(p)!=2 for p in points.values()):
        return dict(n=n,status='pending',kappa=None)
    a,b=sorted(reviewers)
    x=Counter(p[a] for p in points.values())
    y=Counter(p[b] for p in points.values())
    expected=sum(x[k]*y[k] for k in STRATA)/n**2
    observed=sum(p[a]==p[b] for p in points.values())/n
    return dict(n=n,status='needs_adjudication' if n>=300 and set(x)==set(y)==STRATA else 'pending',
                kappa=(observed-expected)/(1-expected) if expected<1 else None)
