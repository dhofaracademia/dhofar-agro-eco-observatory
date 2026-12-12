import json
from pathlib import Path
import sys
import unittest
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.season import (compare, seasonal_unit, split_controls, control_series,
                            FIXED, CONTROL_PATH, SUMMARY_PATH, publish_season)
from engines.observation_integrity import count_alerts, publish_release_with_pointer
from engines.aou_identity import segment_probability_mask

DATA = Path(__file__).resolve().parents[3] / "app/public/data"
WINDOW = [53.7, 17.9, 53.98, 18.15]


def series(late):
    return {f"2026-{month}-{i:02}": val for month, val in [("09", .25), ("11", late)] for i in (1, 2, 3)}


class SeasonTests(unittest.TestCase):
    def test_thresholds_and_minimum(self):
        for value, expected in [(.29, "greened"), (.21, "declined"), (.2899, "stable")]:
            self.assertEqual(compare(series(value), 2026)["change"], expected)
        short = series(.5)
        short.pop("2026-09-02")
        self.assertEqual(compare(short, 2026)["change"], "insufficient")

    def test_quality_and_matched_reference(self):
        obs = [dict(date=d, ndvi=v, tile="T", series_scope="aou_members_aggregate",
                    assessability="assessable", observation_role="current_observation",
                    valid_area_fraction=.8) for d, v in series(.35).items()]
        obs.append(dict(obs[0], date="2026-09-15", ndvi=.99, observation_role="retained_last_good"))
        obs.append(dict(obs[0], date="2026-09-20", ndvi=.99, series_scope="window_not_aou"))
        unit = dict(aou_id="test", observations=obs, ag_class="possible")
        ref = {("T", d): v for d, v in series(.27).items()}
        result = seasonal_unit(unit, 2026, ref)
        self.assertEqual(result["monthly"]["2026-09"], {"median": .25, "n_obs": 3})
        self.assertAlmostEqual(result["relative_delta"], .08)
        ref.pop(("T", "2026-09-01"))
        self.assertIsNone(seasonal_unit(unit, 2026, ref)["relative_delta"])
        obs[0]["valid_area_fraction"] = .01
        self.assertEqual(seasonal_unit(unit, 2026, ref)["change"], "insufficient")
        self.assertEqual(unit["ag_class"], "possible")

    def test_controls_are_excluded_even_if_high_signal(self):
        features = [dict(f, properties=dict(ndvi=.8, ndmi=.3, clear_fraction=1, pixel_count=2500,
                    date="2026-12-08", tile="T", product_id="x", alert="healthy",
                    agricultural_probability=99)) for f in FIXED]
        remaining, rows = split_controls(features)
        self.assertEqual(len(rows), 6)
        self.assertFalse(segment_probability_mask(remaining))
        self.assertEqual(sum(count_alerts(remaining).values()), 0)
        registry = {"units": [{"geometry": FIXED[0]["geometry"]}]}
        self.assertFalse(control_series(rows, registry, WINDOW, {})["features"][0]["properties"]["active"])

    def test_release_includes_both_and_keeps_registry_clean(self):
        with TemporaryDirectory() as tmp:
            stage = Path(tmp) / "stage"
            (stage / "aou").mkdir(parents=True)
            for name in ["aou_registry.json", "aou_observations.json"]:
                raw = (DATA / "aou" / name).read_bytes()
                self.assertNotIn(b"CTRL-", raw)
                (stage / "aou" / name).write_bytes(raw)
            history = json.loads((DATA / CONTROL_PATH).read_text())
            publish_season(stage, {}, history, WINDOW, "2026-12-08", "trial")
            out = Path(tmp) / "public"
            publish_release_with_pointer(stage_root=stage, public_root=out, release_id="trial",
                                         relative_paths=[CONTROL_PATH, SUMMARY_PATH])
            release = out / "releases/trial"
            doc = json.loads((release / CONTROL_PATH).read_text())
            self.assertEqual(len({f["properties"]["id"] for f in doc["features"]}), 6)
            for f in doc["features"]:
                p = f["properties"]
                if p["active"]:
                    self.assertGreaterEqual(p["distance_m"], 500)
                    self.assertTrue(all("ndmi" in row and "ndvi" in row for row in p["observations"]))
            self.assertEqual(json.loads((release / SUMMARY_PATH).read_text())["release_id"], "trial")


if __name__ == "__main__":
    unittest.main()
