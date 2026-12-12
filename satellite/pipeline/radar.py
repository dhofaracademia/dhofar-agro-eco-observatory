"""Separate Sentinel-1 RTC evidence; no optical classifier inputs are written."""

import json
from datetime import date, timedelta, datetime, timezone
from math import log10
from pathlib import Path
import requests
from engines.pc_sample import sample

ROOT = Path(__file__).resolve().parents[2] / "app/public/data"
ENDPOINT = "https://planetarycomputer.microsoft.com/api/stac/v1/search"


def observations(item, vv, vh):
    props = item["properties"]
    for uid in sorted(vv.keys() & vh.keys()):
        a, b = vv[uid][0], vh[uid][0]
        if min(a, b) <= 0:
            continue
        yield dict(
            id=uid,
            date=props["datetime"][:10],
            source=item["id"],
            orbit=props["sat:relative_orbit"],
            direction=props["sat:orbit_state"],
            vv_db=round(10 * log10(a), 3),
            vh_db=round(10 * log10(b), 3),
            vh_vv=round(b / a, 5),
            pixels=min(vv[uid][1], vh[uid][1]),
        )


def scenes(today):
    start = today - timedelta(days=42)
    params = dict(
        collections="sentinel-1-rtc",
        bbox="53.0,16.55,55.0,18.15",
        limit=100,
        datetime=f"{start}T00:00:00Z/{today}T23:59:59Z",
    )
    r = requests.get(ENDPOINT, params=params, timeout=60)
    r.raise_for_status()
    doc = r.json()
    if any(link["rel"] == "next" for link in doc["links"]):
        raise RuntimeError("Search truncated")
    return doc["features"]


def flag_wetting(rows, ledger):
    """Bare optical ground in the preceding week + sudden same-track rise."""
    by_id = {u['aou_id']:u['observations'] for u in ledger['units']}
    previous = {}
    for row in rows:
        key = row['id'],row['orbit'],row['direction']
        if row['id'] not in by_id:
            continue
        old = previous.get(key)
        previous[key] = row
        row['possible_irrigation'] = None
        when = date.fromisoformat(row['date'])
        if not old or not 0 < (when-date.fromisoformat(old['date'])).days <= 15:
            continue
        recent = [obs for obs in by_id[row['id']] if obs.get('ndvi') is not None
                  and 0 <= (when-date.fromisoformat(obs['date'])).days <= 7]
        if not recent:
            continue
        obs = max(recent,key=lambda r:r['date'])
        if obs['ndvi'] < .18 and obs.get('ag_class') != 'unassessable':
            row['possible_irrigation'] = row['vv_db']-old['vv_db'] >= 3


def build(today, items, read=sample):
    from hashlib import sha256
    from shapely.geometry import shape

    registry = json.loads((ROOT / "aou/aou_registry.json").read_text())
    units = {u["aou_id"]: u["geometry"] for u in registry["units"]}
    zones = {
        f["properties"]["segment_id"]: f["geometry"]
        for f in json.loads((ROOT / "khareef/corridor_segments.geojson").read_text())[
            "features"
        ]
    }
    areas = units | zones
    path = ROOT / "radar/series.json"
    hashes = {
        k: sha256(json.dumps(g, sort_keys=True).encode()).hexdigest()
        for k, g in areas.items()
    }
    old = json.loads(path.read_text()) if path.exists() else {}
    reuse = old.get("geometry") == hashes
    rows = old.get("rows", []) if reuse else []
    seen = set(old.get("scenes", [])) if reuse else set()
    if not items:
        raise RuntimeError("Empty Sentinel-1 search")
    for item in items:
        if item["id"] in seen or not {"vv", "vh"} <= item["assets"].keys():
            continue
        if not any(
            shape(item["geometry"]).intersects(shape(g)) for g in areas.values()
        ):
            continue
        bands = [read(item, b, areas, zones) for b in ("vv", "vh")]
        rows.extend(observations(item, *bands))
        seen.add(item["id"])
    if not rows:
        raise RuntimeError("No usable acquisitions")
    rows.sort(key=lambda r: (r["date"], r["source"], r["id"]))
    flag_wetting(rows,json.loads((ROOT/'aou/aou_observations.json').read_text()))
    doc = dict(
        provisional=True,
        validation="not_validated",
        evidence="satellite_only",
        checked=today.isoformat(),
        geometry=hashes,
        scenes=sorted(seen),
        rows=rows,
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, indent=2) + "\n")
    tmp.replace(path)


if __name__ == "__main__":
    today = datetime.now(timezone(timedelta(hours=4))).date()
    build(today, scenes(today))
