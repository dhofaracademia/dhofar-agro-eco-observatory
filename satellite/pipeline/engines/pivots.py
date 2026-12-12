"""Exploratory circular footprints in metric coordinates, never classifier inputs."""
from math import pi,sqrt
import numpy as np
from rasterio.features import shapes
from shapely.geometry import shape


def detect(stack, transform):
    if len(stack)<2:
        return []
    peak = np.max(np.where(np.isfinite(stack),stack,-1),axis=0)
    mask = (peak >= .45) & (np.isfinite(stack).sum(axis=0)>=2)
    circles = []
    for geom,_ in shapes(mask.astype('uint8'),mask=mask,transform=transform):
        raw = shape(geom)
        if raw.area < pi*140**2 or raw.area > pi*620**2:
            continue
        poly = raw.simplify(abs(transform.a)*1.2)
        r = sqrt(poly.area/pi)
        circularity = 4*pi*poly.area/poly.length**2
        if not 150 <= r <= 600 or circularity < .85:
            continue
        circle = poly.centroid.buffer(r,resolution=24)
        if circle.intersection(raw).area / circle.union(raw).area < .8:
            continue
        circles.append((circle,round(circularity,4),round(r,1)))
    return circles
