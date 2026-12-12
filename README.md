# مرصد ظفار الزراعي البيئي | Dhofar Agro & Eco Observatory

Bilingual decision-support observatory for Dhofar, Oman.

- Agricultural Observatory — AOU monitoring
- Restoration Observatory — Khareef / mountain intelligence

Imagery Refresh uses Microsoft Planetary Computer STAC (Sentinel-2 L2A). Contains modified Copernicus Sentinel data (ESA). Optional env: `VITE_STAC_SEARCH_URL` (no secrets in repo).

App lives in `app/`.

## Partner FAQ

### What does Gallery Refresh scene list from STAC do?

It queries Microsoft Planetary Computer STAC for recent Sentinel-2 L2A items over the farm corridor and updates the Imagery scene list in the browser (cached in localStorage).

It does **not**:

- recompute AOU alerts / latest_alerts.geojson
- refresh timeseries.json or mountain MPI / suitability stubs
- invent live Khareef onset or official farm boundaries

### Deprecated: `app/scripts/ingest_s2.py`

**Do not run** `app/scripts/ingest_s2.py` for production refresh. It is deprecated / unused reference code; its outputs are not read by the live UI.

Use the offline AOU pipeline instead:

    cd satellite/pipeline
    pip install -r requirements.txt
    MONITOR_OUT_DATA=../../app/public/data python run_monitor.py

Gallery STAC refresh (`stacRefresh.ts` browser path) is unchanged and independent of both scripts.

### How do I refresh the AOU / farm-monitor layer?

Run the offline pipeline (same outputs the UI reads from app/public/data/):

Commands:

    cd satellite/pipeline
    pip install -r requirements.txt
    MONITOR_OUT_DATA=../../app/public/data python run_monitor.py

Writes:

- app/public/data/latest_alerts.geojson
- app/public/data/timeseries.json
- app/public/data/meta/last_refresh.json

### Automatic readings refresh

The workflow `.github/workflows/monitor.yml` checks daily at 05:17 UTC (09:17 Oman)
and supports a maintainer-triggered **Run workflow**. It becomes active after it is
merged into the default branch with GitHub Actions and contents-write enabled.
A daily check does not guarantee a daily usable observation.

The refresh job keeps the last-good data on failures, skips unchanged candidate
scenes and publishes complete releases. Public check status is kept separately
from satellite observation time. The visitor's update button only checks already
published results. See [activation and verification](docs/AUTOMATIC_REFRESH_AND_GUIDE.md).

### Honesty locks (unchanged)

- Fog-only T. dhofarica; Suitability != Confidence; no hydrology claims; four farm codes; no fake live MPI/Khareef; AOU != official farm; STAC refresh != AOU recompute.

## v0.4 Phase-1 — Agricultural engines (this branch)

> **Note:** `docs/SCIENCE_LOCKS_*.md` are **AI pipeline role locks** (Agrofostery Scientist / AgriTech / Programmer / Chief of Staff = agent roles). Independent human scientific review is still pending; not Authority/EA approval.

Binding science: `docs/SCIENCE_LOCKS_v0.4_phase1_2.md`  
Schemas: `docs/spec_0.4/`  
Roadmap (Phases 2–6 listed, not built): `docs/ROADMAP_v0.4_decision_engines.md`

### What Phase 1 ships

- Agricultural Probability Engine (expert v1 weights; NDRE renorm when unavailable)
- Persistent AOU IDs (`AOU-NJ-######`) via centroid + IoU ≥ 0.3 — never cell index
- Water / Vigor stress scores → existing alert codes
- Biotic risk flag `possible_biotic_stress` only (field verification; never pest certainty)
- NDRE when B05 (or documented B06/B07 fallback) present; else `ndre: null` + `ndre_available: false`
- Analysis UX: Overview / Spatial / Temporal / Decision (EN+AR)

### Out of scope here

Mountain decision UI; Seed / Restoration Seed UI; Field/Learning; fake live MPI/Khareef. (Phase-3 decision + Phase-4 seed **artifacts** ship offline — see below.)

### Run

Full STAC monitor (writes alerts + calls AgProb engines):

```bash
cd satellite/pipeline
pip install -r requirements.txt
MONITOR_OUT_DATA=../../app/public/data python run_monitor.py
```

Offline enrich from existing `latest_alerts.geojson` (no PC raster re-read):

```bash
cd satellite/pipeline
MONITOR_OUT_DATA=../../app/public/data python run_ag_probability.py
```

Additional artifacts:

- `app/public/data/aou/aou_registry.geojson`
- `app/public/data/aou/aou_registry.json`
- `app/public/data/aou/aou_observations.json`

500 m grid remains fallback/debug (`geometry_kind=monitoring_grid_500m`); segmented AOUs are the product path.

## v0.4 Phase-4 — Seed Intelligence (artifacts scaffold)

Binding science: `docs/SCIENCE_LOCKS_v0.4_phase1_2.md` §Phase4 (Forbidden table).  
Roadmap: `docs/ROADMAP_v0.4_decision_engines.md` §35 مرحلة 4.  
Notes: `satellite/pipeline/SEED_PHASE4_NOTES.md`.

### What Seed Intelligence does

- Domain-separated Site × Species **matrix scaffold** (`agriculture_aou` vs `restoration_mountain` — never mixed)
- Authority-pending species catalog (`authority_source: pending_agrofostery`) with starter rows: سدر *Ziziphus spina-christi*, سمر *Vachellia tortilis*, غاف *Prosopis cineraria*, irrigated/fodder placeholder; fog-escarpment *Terminalia dhofarica* (syn. *Anogeissus dhofarica*)
- Field stubs: species_suitability (unvalidated), seed_recommendation (manual), timing_window (calendar heuristic provisional), seed_provenance (`local_preferred`), seeding_protocol (enum / operator-confirmed)
- Offline artifacts under `satellite/pipeline/artifacts/seed/`

### What it does **not**

- Species suitability as **operational truth**
- Auto campaign planner official numbers (`campaign_ha`, `seed_kg`, `crew_days`)
- Analysis / Restoration / Map Seed UI (deferred follow-up)
- Mountain partner UI or Decision→species candidate wiring (forbidden until post-khareef re-sign-off)
- Pest certainty, soil moisture %, live Khareef onset
- Cross-domain recommendations

**Contact Agrofostery Authority before any seeding campaign.**

### Run

```bash
cd satellite/pipeline
python3 run_seed_intelligence.py
```

Artifacts: `species_catalog.json`, `site_species_matrix.json`, `seed_intelligence.json`, `seeding_protocol.stubs.json`, `run_meta.json`.



## v0.4 Phase-5 — Field Loop (offline artifacts)

Binding: `docs/SCIENCE_LOCKS_v0.4_phase5_field_loop.md`  
Runner: `cd satellite/pipeline && python run_field_loop.py`  
Artifacts: `satellite/pipeline/artifacts/field/` (not `app/public/`). Mountain UI Hold. No partner Field UI. No fabricated rates.


## v0.4 Phase-6 — Learning (offline artifacts)

Binding: `docs/SCIENCE_LOCKS_v0.4_phase6_learning.md`  
Machine twin: `docs/phase6_learning_scaffold.json`  
Notes: `satellite/pipeline/LEARNING_PHASE6_NOTES.md`  
Runner: `cd satellite/pipeline && python run_learning_loop.py`  
Artifacts: `satellite/pipeline/artifacts/learning/` (not `app/public/`).

Joins Decision/Seed ids to Field Loop `SE-` / `FO-` samples. Eligible pairs only (`LP-`). Counts only — no published %. Ledger stays `frozen_expert_v1`. Mountain UI Hold. No Learning UI.


## What the platform can and cannot tell you

Satellite observations describe vegetation, not ownership, crop identity, irrigation
decisions or certified field conditions. All extra evidence is provisional and
not_validated. Suitability, confidence and data quality remain separate.

### Historical replay
Install satellite/pipeline/requirements-history.txt. From the repo root run
`python satellite/pipeline/history_store.py --cache /tmp/observations` (resumable,
optional `--year YYYY` workers), then repeat with `--export /tmp/snapshots`.
Every snapshot is identified by the SHA-256 of its source IDs, geometry, method
and observations. Keep old snapshots immutable. Publish the JSON/Parquet pair
from the same snapshot under app/public/data/history. Do not mix geometry versions.
The first full snapshot (4d9b4ff2c811f4f1f325144288da9616616b7bb6029f87f37bf1d822504eda8a)
covers January 2019 to 8 December 2026. Of 603 distinct pinned acquisition
dates, 580 contributed at least one usable polygon and 23 contributed none.
There are 1,632 month/footprint rows across 11 units and 6 controls.
Completeness describes processing, not cloud-free coverage. December 2026
is partial. First sustained green year is limited by the start of the archive;
it cannot date establishment. New releases may reuse this explicitly dated
baseline only on matching footprints. Run the historical workflow after adding
new pinned acquisitions to advance the cutoff.

One fixed Sentinel-2 L2A tile (39QYA), one pinned product per date, same SCL
mask, 20 m polygon sampling, at least 50 pixels and half the footprint clear.
Medians use each clear date once. Reflectance uses the product's scale and offset
before index calculation. Compare within this series, not against the live grid
estimator (different spatial aggregation and radiometry). No class is recomputed.

### Interpreting the additional evidence
Run `python satellite/pipeline/engines/history.py` after exporting the monthly pair.
Two dates per median, three previous years and nonzero MAD are mandatory. Raw MAD
departures of ±2 describe unusual greenness, not statistical significance. The first
three consecutive monthly NDVI medians ≥0.40 are a proxy for sustained vegetation.

The daily mountain check and each Sentinel-1 observation have different dates.
RTC series compare the same relative orbit and direction. VH and VH/VV respond
to vegetation, terrain and moisture. A 3 dB VV rise in ≤15 days after a recent
bare optical reading could be irrigation, rain or a surface change. It cannot
unlock a seeding decision. Broad mountain envelopes use a 96×96 sample.

In satellite/pipeline, run `python -m engines.consistency --refresh` to update
geometry-keyed WorldCover 2021 and IO 2023 samples. Changed footprints abstain
until re-sampled. Compare likely/very_likely and unlikely to majority cropland;
skip mixed, possible and unassessable cases. Old land cover and current activity
are not interchangeable. Stability is separate: drop each date once, including
the latest, and flag class changes in more than 20% of runs. A stable classification
can still be wrong. These checks do not change the operational classifier.

### Circular patterns, updates and reuse
Run `python satellite/pipeline/pivot_survey.py` to replay three December windows
on the covered part of tile 39QYA. Dashed circles are candidates, not cadastral
boundaries. Repeated greenness need not be a new farm. Two sufficiently sampled
bare windows can suggest inactivity, not prove abandonment.

Each production build generates /data/feeds/<aou_id>.json and .rss. The Analysis
page links to a release-specific bulletin. It compares two seven-day windows;
each needs at least two same-tile readings. A gap is not a zero. Use
`python satellite/pipeline/bulletin.py` with Pillow and optionally BULLETIN_FONT
to render a new edition. Save for offline lookup on Analysis before travelling;
external map tiles and live checks require a connection.

GET /api/observations returns public satellite summaries. Pass an optional
`release_id` (defaults to latest) and/or `aou_id`. Example:
`/api/observations?release_id=20261209T185936Z-41967e6d&aou_id=AOU-NJ-000001`.
Public CORS, no credentials. X-Evidence-Status is provisional / not_validated.
The 60 requests per minute limit is per address per running instance, not a
distributed quota. A 429 response carries Retry-After. Unversioned archives
without a matching internal release ID are not served.

### Replaying the frozen archive
The Sentinel-2 historical replay workflow runs all eight years on manual dispatch.
Its review check exercises 2019 and 2024 (the two failed year requests in the
first catalog run); other years are not implied by that check. Each yearly bundle
contains per-scene samples indexed by footprint hash. The full assembly uses
`--require-complete` and produces a content-addressed archive. Annual catalog
search results are filtered against the pinned list; replacement products are
not substituted. A zero-clear-pixel scene counts as processed, never as NDVI 0.

### Optical replay
Install satellite/pipeline/requirements-history.txt and run `make reproduce RELEASE=20261209T185936Z-41967e6d` at this revision. Requires Planetary Computer access. Uses 603 pinned IDs; decoded snapshot rows must match exactly after stored rounding. Ledger reconciliation allows 0.02 index units, no missing dates or count differences. This reproduces the optical archive, not the legacy alert model or radar.

### AOU-NJ-000007 · 2026-12-08

[True colour](app/public/evidence/AOU-NJ-000007-2026-12-08/true-colour.png) ·
[NDVI](app/public/evidence/AOU-NJ-000007-2026-12-08/ndvi.png) ·
[GeoTIFF](app/public/evidence/AOU-NJ-000007-2026-12-08/pixels.tif) ·
[Measurement and STAC product](app/public/evidence/AOU-NJ-000007-2026-12-08/measurement.json)

The cyan outline lies outside the sampled footprint. The 30-pixel context margin is excluded.
The old four-cell aggregate was 0.2517. The median of the 2,500 valid pixel NDVI values
is 0.823074 (IQR 0.137268), with 2,225 at or above 0.4. This checks a satellite
measurement and does not establish land use. Fixed registry units use tile 39QYA, SCL
4/5, positive red, NIR and SWIR reflectances, and at least 50 valid pixels covering
at least half of the footprint. Coarser B11 and SCL are nearest-neighbour samples.
The live ledger starts 2026-08-17. Earlier observations, controls and reference cells
are archived separately from the live unit view. The monthly baseline retains its frozen
cutoff. Geometry changes require a new archive replay.

Run `python satellite/pipeline/tests/test_published_ledger.py` offline to compare
the release pointer, mirrors, daily Parquet rows and chip. Re-fetch the chip with
`python satellite/pipeline/evidence_chip.py`. The sealed previous release remains available.
