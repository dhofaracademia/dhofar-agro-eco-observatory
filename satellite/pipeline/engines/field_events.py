import json
import numpy as np
from rasterio.features import geometry_mask
from rasterio.warp import transform_geom


def events(years):
    active = False
    bare = 0
    for year,values in sorted(years.items()):
        if len(values)<2:
            bare = 0
            continue
        if sum(v >= .4 for v in values) >= 2:
            if not active:
                yield dict(year=year,event='first_sustained_signal')
            active=True
        bare = bare+1 if active and max(values)<.18 else 0
        if bare>=2:
            yield dict(year=year,event='possible_inactivity')
            active=False
            bare=0


def publish(features,windows,transform,sources,out):
    write_overlap(features,out)
    units={}
    checks={}
    for f in features:
        props=f['properties']
        geom=transform_geom(4326,32639,f['geometry'])
        years={}
        daily={}
        for year,stack in windows.items():
            mask=geometry_mask([geom],stack[0].shape,transform,invert=True)
            values=[image[mask] for image in stack]
            for source,a in zip(sources[year],values,strict=True):
                if np.isfinite(a).sum()>=max(50,a.size*.5):
                    day=source.split('_')[2][:8]
                    daily[f'{day[:4]}-{day[4:6]}-{day[6:]}']=float(np.nanmedian(a))
            years[year]=[round(float(np.nanmedian(a)),5) for a in values
                         if np.isfinite(a).sum() >= max(50,a.size*.5)]
        checks[props['id']]=list(rapid_drops(daily))
        changes=list(events(years))
        units[props['id']]=dict(ndvi=years,events=changes)
    (out/'drop_checks.json').write_text(json.dumps(checks,indent=2))
    doc=dict(validation='not_validated',provisional=True,evidence='satellite_only',
             window='early_december_only',sources=sources,units=units)
    (out/'field_events.json').write_text(json.dumps(doc,indent=2)+'\n')


def rapid_drops(series):
    from datetime import date
    rows=sorted(series.items())
    for i,((start,a),(day,b)) in enumerate(zip(rows,rows[1:])):
        if (date.fromisoformat(day)-date.fromisoformat(start)).days<=7 and round(a-b,6)>=.3:
            status='needs_next_observation'
            if i+2<len(rows):
                status='confirmed' if round(a-rows[i+2][1],6)>=.3 else 'rebounded'
            yield dict(date=day,status=status)


def overlap(features,registry):
    from shapely.geometry import shape
    def polygon(g):
        return shape(transform_geom(4326,32639,g))
    table={}
    for f in features:
        pivot=polygon(f['geometry'])
        links=[]
        for u in registry:
            area=pivot.intersection(polygon(u['geometry'])).area
            if area>0:
                links.append(dict(aou_id=u['aou_id'],shared_area_pct=round(100*area/pivot.area,4)))
        table[f['properties']['id']]=links
    return dict(denominator='pivot_area',add_to_registry=False,links=table)


def write_overlap(features,out):
    registry=json.loads((out.parent/'aou/aou_registry.json').read_text())['units']
    (out/'pivot_overlap.json').write_text(json.dumps(overlap(features,registry),indent=2)+'\n')
