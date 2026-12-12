"""Reproduce supplemental evidence without changing any immutable release."""
import json
from pathlib import Path
from collections import defaultdict
from engines.season import split_controls, publish_season

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2] / "app/public/data"
    rid = json.loads((root / "latest_release.json").read_text())["release_id"]
    rows = defaultdict(list)
    for file in sorted(root.glob("releases/*/latest_alerts.geojson")):
        if file.parent.name > rid:
            continue
        fc = json.loads(file.read_text())
        _, part = split_controls(fc["features"])
        for cid, observations in part.items():
            rows[cid].extend(observations)
    current = json.loads((root / "latest_alerts.geojson").read_text())["properties"]
    for name in ["aou/aou_registry.json", "aou/aou_observations.json"]:
        if json.loads((root / name).read_text())["release_id"] != rid:
            raise ValueError("AOU mirror does not match release")
    if current["release_id"] != rid:
        raise ValueError("Grid mirror does not match release")
    publish_season(root, rows, {}, current["window_bbox"], current["date"], rid)
