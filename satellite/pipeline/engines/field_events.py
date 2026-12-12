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
    units={}
    for f in features:
        props=f['properties']
        geom=transform_geom(4326,32639,f['geometry'])
        years={}
        for year,stack in windows.items():
            mask=geometry_mask([geom],stack[0].shape,transform,invert=True)
            values=[image[mask] for image in stack]
            years[year]=[round(float(np.nanmedian(a)),5) for a in values
                         if np.isfinite(a).sum() >= max(50,a.size*.5)]
        changes=list(events(years))
        units[props['id']]=dict(ndvi=years,events=changes)
    doc=dict(validation='not_validated',provisional=True,evidence='satellite_only',
             window='early_december_only',sources=sources,units=units)
    (out/'field_events.json').write_text(json.dumps(doc,indent=2)+'\n')
