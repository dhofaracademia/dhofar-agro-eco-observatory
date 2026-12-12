import sys, unittest, json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from radar import observations


class Backscatter(unittest.TestCase):
    def test_pair(self):
        item = dict(
            id="scene",
            properties={
                "datetime": "2026-11-01",
                "sat:relative_orbit": 28,
                "sat:orbit_state": "ascending",
            },
        )
        rows = list(
            observations(
                item,
                {"a": [0.1, 90], "b": [1, 77], "c": [0, 70]},
                {"a": [0.01, 80], "c": [1, 70]},
            )
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(
            (rows[0]["vv_db"], rows[0]["vh_db"], rows[0]["vh_vv"]), (-10, -20, 0.1)
        )
        self.assertEqual(rows[0]["pixels"], 80)


if __name__ == "__main__":
    unittest.main()
