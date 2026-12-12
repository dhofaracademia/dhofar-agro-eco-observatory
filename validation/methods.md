# Najd screening protocol — candidate for review

**Question.** Is the clear part of a fixed polygon greener than in prior years in the same month? Land tenure, crop identity, irrigation and causes of decline cannot be determined.

**Sampling.** Replay pinned Sentinel-2 L2A scenes on tile 39QYA. Within each registered polygon retain SCL 4/5, positive corrected reflectance, at least 50 valid pixels and half the footprint. Use 10 m grid medians, quartiles and share of valid pixels with NDVI ≥ 0.4. Resampling does not improve SWIR resolution. Radar is separate proxy evidence.

**Comparison.** Monthly medians of clear dates; compare at least three prior years using scale max(1.4826 MAD, 0.03). Bootstrap dates, not pixels. Seasonal autocorrelation and clouds can bias intervals. Compare 2026 selected sites separately from stratified reference cells. Coverage gaps are not bare land.

**Independent test requested.** Two non-builders label at least 300 distinct dated points across five strata independently. Compute κ before adjudication. Predefine activity mapping and obtain temporally matched repeated labels for change; single images cannot establish trend. Report class confusion and Wilson intervals, disclosing spatial dependence. Review boundaries, temporal leakage, sampling bias and uncertainty before recommending planning use.

**Status.** Proposed methods, not evidence of production reconciliation or external review.
