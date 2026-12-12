"""Coverage-gated raster sampling from Planetary Computer STAC features."""

import planetary_computer as pc
import numpy as np
import rasterio
from shapely.geometry import shape, box
from rasterio.warp import transform_geom
from rasterio.features import geometry_mask
from rasterio.windows import from_bounds
from affine import Affine


def sample(item, band, areas, coarse=(), category=None):
    out = {}
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_TIMEOUT="35",
        GDAL_HTTP_MAX_RETRY="1",
    ):
        with rasterio.open(pc.sign(item["assets"][band]["href"])) as ds:
            for uid, g in areas.items():
                if not shape(item["geometry"]).intersects(shape(g)):
                    continue
                q = shape(transform_geom(4326, ds.crs, g))
                if not box(*ds.bounds).intersects(q):
                    continue
                w = from_bounds(*q.bounds, transform=ds.transform)
                n = 96 if uid in coarse else max(1, round(w.height))
                m = 96 if uid in coarse else max(1, round(w.width))
                v = ds.read(1, window=w, out_shape=(n, m), masked=True, boundless=True)
                inside = geometry_mask(
                    [q],
                    (n, m),
                    ds.window_transform(w) * Affine.scale(w.width / m, w.height / n),
                    invert=True,
                )
                a = v.data[
                    inside & ~np.ma.getmaskarray(v) & (v.data > 0) & np.isfinite(v.data)
                ]
                if len(a) < max(20, inside.sum() * 0.5):
                    continue
                out[uid] = [
                    (
                        round(float(np.median(a)), 7)
                        if category is None
                        else round(float(np.mean(a == category)), 4)
                    ),
                    len(a),
                    int(inside.sum()),
                ]
    return out
