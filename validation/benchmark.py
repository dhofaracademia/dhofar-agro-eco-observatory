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


def ratio(k,n):
    if not n:return None
    z=1.959964
    p=k/n
    m=1+z*z/n
    center=(p+z*z/(2*n))/m
    width=z*(p*(1-p)/n+z*z/(4*n*n))**.5/m
    return dict(n=n,value=p,lower=max(0,center-width),upper=min(1,center+width))


def metrics(pairs,classes):
    counts=Counter(pairs)
    if any(a not in classes or b not in classes for a,b in counts):
        raise ValueError('Invalid reference class')
    n=sum(counts.values())
    if n<30:return dict(status='too_few_comparisons',n=n)
    return dict(n=n,confusion={a:{b:counts[a,b] for b in classes} for a in classes},
                accuracy=ratio(sum(counts[c,c] for c in classes),n),
                classes={c:dict(precision=ratio(counts[c,c],sum(counts[x,c] for x in classes)),
                                recall=ratio(counts[c,c],sum(counts[c,x] for x in classes)))
                         for c in classes})

def decision_tier(precision=None, *, published=False):
    if (published and precision and precision.get('n',0)>=30
            and 0.70<=precision['lower']<=precision['value']<=1 and precision['value']>=0.80):
        return 2
    return 1
