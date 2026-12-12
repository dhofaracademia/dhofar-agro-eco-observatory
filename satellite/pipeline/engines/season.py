"""Descriptive evidence only. Never write to AOU observations or decisions."""
from collections import defaultdict
from datetime import date
from pathlib import Path
from statistics import median
import json
import math

from pyproj import Transformer
from shapely.geometry import shape, box
from shapely.ops import transform
from engines.observation_integrity import cell_assessability

FIXED = json.loads(Path(__file__).with_name("najd_controls.geojson").read_text())["features"]
CONTROL_PATH = "controls/control_observations.json"
SUMMARY_PATH = "decision/season_summary.json"


def grid_key(f):
    # Compare the entire pixel footprint, never substitute the nearest available cell.
    return tuple((round(x, 7), round(y, 7)) for x, y in f["geometry"]["coordinates"][0])


def split_controls(features):
    lookup = {grid_key(f): f["properties"]["id"] for f in FIXED}
    normal, rows = [], defaultdict(list)
    for f in features:
        cid = lookup.get(grid_key(f))
        if not cid:
            normal.append(f)
            continue
        p = f["properties"]
        if (cell_assessability(p) == "assessable" and p.get("assessability", "assessable") == "assessable"
                and (p.get("clear_fraction") or 0) >= .5 and (p.get("pixel_count") or 0) >= 50
                and all(math.isfinite(p[k]) for k in ("ndvi", "ndmi"))):
            rows[cid].append({k: p[k] for k in ("date", "product_id", "tile", "ndvi", "ndmi", "clear_fraction")})
    return normal, rows


def control_series(rows, registry, window, previous):
    project = Transformer.from_crs(4326, 32639, always_xy=True).transform
    farms = [transform(project, shape(u["geometry"])) for u in registry["units"]]
    history = {f["properties"]["id"]: f for f in previous.get("features", [])}
    output = []
    for f in FIXED:
        props = f["properties"]
        cid = props["id"]
        poly = shape(f["geometry"])
        if not box(*window).covers(poly):
            raise ValueError("Control outside Najd window")
        projected = transform(project, poly)
        distance = min((projected.distance(g) for g in farms), default=None)
        old = history.get(cid)
        series = {}
        if old and grid_key(old) == grid_key(f):
            series.update({r["date"]: r for r in old["properties"]["observations"]})
        series.update({r["date"]: r for r in rows.get(cid, [])})
        # Recheck new registry boundaries and vegetation on every publication.
        active = (distance is not None and distance >= 500 and len(series) >= 3
                  and all(0 <= r["ndvi"] <= .18 for r in series.values()))
        output.append({**f, "properties": {**props, "active": active,
                       "distance_m": round(distance, 2) if distance is not None else None,
                       "role": "control_not_farm", "observations": [series[d] for d in sorted(series)]}})
    return {"type": "FeatureCollection", "features": output,
            "verification": "satellite_only", "validation": "not_validated", "provisional": True}


def compare(series, year):
    early = [v for d, v in series.items() if d.startswith(f"{year}-09-")]
    late = [v for d, v in series.items() if d[:7] in (f"{year}-11", f"{year}-12")]
    delta = round(median(late) - median(early), 6) if min(len(early), len(late)) >= 3 else None
    return {"sep": median(early) if early else None, "nov_dec": median(late) if late else None,
            "n_obs": {"sep": len(early), "nov_dec": len(late)}, "delta": delta,
            "change": "insufficient" if delta is None else "greened" if delta >= .04
            else "declined" if delta <= -.04 else "stable"}


def seasonal_unit(unit, year, reference):
    # One sample per date, same aggregation method and tile; exclude retained snapshots.
    eligible = [r for r in unit["observations"] if
                r.get("series_scope") in ("aou_members_aggregate","aou_pixel_median") and r.get("assessability") == "assessable"
                and r.get("observation_role") in ("current_observation", "historical_observation")
                and (r.get("valid_area_fraction") or 0) >= .2 and r.get("tile")
                and r.get("ndvi") is not None and math.isfinite(r["ndvi"])
                and f"{year}-09-01" <= r["date"] <= f"{year}-12-31"]
    tile = max(eligible, key=lambda r: r["date"])["tile"] if eligible else None
    series = {r["date"]: r["ndvi"] for r in eligible if r["tile"] == tile}
    monthly = defaultdict(list)
    for d, v in series.items():
        monthly[d[:7]].append(v)
    result = compare(series, year)
    shared = {d: reference[tile, d] for d in series if (tile, d) in reference}
    base = compare(shared, year)
    matched = compare({d: series[d] for d in shared}, year)
    latest = max(series, default=None)
    peak = max(series, key=series.get) if series else None
    return {"aou_id": unit["aou_id"], **result, "tile": tile,
            "monthly": {k: {"median": median(v), "n_obs": len(v)} for k, v in sorted(monthly.items())},
            "peak_date": peak, "peak": series.get(peak), "last_date": latest, "last": series.get(latest),
            "drop": bool(len(series) >= 3 and round(series[peak] - series[latest], 6) >= .04),
            "matched_control": base, "matched_aou_delta": matched["delta"],
            "relative_delta": None if base["delta"] is None else round(matched["delta"] - base["delta"], 6)}


def summarize(ledger, registry, controls, asof):
    year = date.fromisoformat(asof).year - (int(asof[5:7]) < 9)
    daily = defaultdict(list)
    for f in controls["features"]:
        if f["properties"]["active"]:
            for r in f["properties"]["observations"]:
                daily[r["tile"], r["date"]].append(r["ndvi"])
    reference = {k: median(vals) for k, vals in daily.items() if len(vals) >= 3}
    new, strong = [], []
    for u in registry["units"]:
        if f"{year}-09-01" <= (u.get("first_seen_date") or "") <= f"{year}-12-31":
            new.append(u["aou_id"])
        if u.get("ag_class") in ("likely", "very_likely") and u.get("last_seen_date") == asof and asof[:4] == str(year):
            strong.append(u["aou_id"])
    return {"year": year, "as_of": asof, "controls_excluded_from_alerts": True, "new_units": new, "strong_current": strong,
            "majority_new": len(strong) >= 3 and len(set(new).intersection(strong)) * 2 > len(strong),
            "units": [seasonal_unit(u, year, reference) for u in ledger["units"]],
            "verification": "satellite_only", "validation": "not_validated", "provisional": True}


def publish_season(stage, rows, previous, window, asof, rid):
    registry = json.loads((stage / "aou/aou_registry.json").read_text())
    ledger = json.loads((stage / "aou/aou_observations.json").read_text())
    controls = control_series(rows, registry, window, previous)
    summary = summarize(ledger, registry, controls, asof)
    for rel, doc in [(CONTROL_PATH, controls), (SUMMARY_PATH, summary)]:
        path = stage / rel
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps({**doc, "release_id": rid}, separators=(",", ":"), allow_nan=False) + "\n")

