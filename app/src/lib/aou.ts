export type AlertKind = "bare" | "healthy" | "water_attention" | "vigor_attention" | "unclear";

export type AgEvidence = {
  version: string;
  calibrated_probability: boolean;
  score: number;
  correlated_floor_collapse: boolean;
  vegetation_features_at_floor: boolean;
  weights: Record<string, number>;
  sources: Record<string, string>;
  contributions_points: Record<string, number>;
  swir_coverage?: { clear_members: number; measured_members: number; complete: boolean };
};

export type AouAlertProps = {
  valid_pixels?: number;
  footprint_pixels?: number;
  green_fraction?: number;
  area_ha_est?: number;
  alert: AlertKind;
  ndvi: number;
  ndmi: number;
  date: string;
  source: string;
  product_id: string;
  tile: string;
  cloud_cover?: number;
  pixel_count?: number;
  ndvi_p25_veg?: number;
  ndmi_p25_veg?: number;
  /** Persistent AOU id when cell overlaps a segmented unit — never a farm name. */
  aou_id?: string | null;
  ndre?: number | null;
  ndre_available?: boolean;
  ndre_status?: string;
  agricultural_probability?: number;
  ag_evidence?: AgEvidence | null;
  ag_class?: string;
  water_stress_score?: number;
  vigor_stress_score?: number;
  possible_biotic_stress?: boolean;
  data_quality_confidence?: number;
  geometry_kind?: string;
  /** AOU/cell-scoped clear dates — never window length. */
  n_clear_dates?: number;
  n_dates_above_bare?: number;
  temporal_evidence_sufficient?: boolean;
  biotic_unknown_reason?: string | null;
  refresh_status?: string;
  assessability?: "assessable" | "unassessable" | string;
  /** current_observation vs retained_last_good (deep re-check). */
  observation_role?: "current_observation" | "retained_last_good" | string;
  /** possible | unknown | not_flagged — never confirmed pest. */
  biotic_status?: "possible" | "unknown" | "not_flagged" | string;
  assessable_cell_fraction?: number | null;
  valid_area_fraction?: number | null;
  aggregate_id?: string | null;
  discovery_status?: "provisional_new" | "established" | string;
  discovery_action?: "mint" | "match" | string;
  match_iou?: number | null;
  persistence_status?: string;
  persistence_feature?: number | null;
};

export type AouFeature = {
  type: "Feature";
  geometry: { type: string; coordinates: number[][][] | number[][][][] };
  properties: AouAlertProps;
};

/** Centroid of outer ring (Polygon) or first polygon ring (MultiPolygon). */
export function featureCentroid(feature: AouFeature): { lon: number; lat: number } {
  const g = feature.geometry;
  let ring: number[][] | undefined;
  if (g.type === "Polygon") {
    ring = (g.coordinates as number[][][])[0];
  } else if (g.type === "MultiPolygon") {
    ring = (g.coordinates as number[][][][])[0]?.[0];
  }
  if (!ring?.length) return { lon: 0, lat: 0 };
  let sx = 0;
  let sy = 0;
  const n = ring.length - (ring.length > 1 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  return { lon: sx / n, lat: sy / n };
}

function hashToSixDigits(lon: number, lat: number): string {
  const s = `${lon.toFixed(5)},${lat.toFixed(5)}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const n = Math.abs(h) % 1_000_000;
  return String(n).padStart(6, "0");
}

/**
 * Prefer persistent registry `aou_id` on properties when present.
 * Fallback is a clearly non-registry display key for monitoring-grid cells
 * without a segmented AOU — never mint AOU-NJ-* from a 500 m cell
 * (SCIENCE_LOCKS §2.2: do not bind identity to cell index).
 */
export function aouIdFromFeature(feature: AouFeature): string {
  const fromProps = feature.properties?.aou_id;
  if (typeof fromProps === "string" && /^AOU-NJ-\d{6}$/.test(fromProps)) {
    return fromProps;
  }
  const { lon, lat } = featureCentroid(feature);
  return `GRID-DISP-${hashToSixDigits(lon, lat)}`;
}

/** Estimated area in hectares from 10 m Sentinel-2 pixels (fallback 25 ha for 500 m cell). */
export function estimatedAreaHa(props: AouAlertProps): number {
  if (typeof props.area_ha_est === "number" && props.area_ha_est > 0) return props.area_ha_est;
  if (typeof props.pixel_count === "number" && props.pixel_count > 0) {
    return Math.round(((props.pixel_count * 100) / 10_000) * 100) / 100;
  }
  return 25;
}

export { dataQualityConfidence } from "./dataQuality";

export type HealthWaterLabels = {
  healthKey: string;
  waterKey: string;
  noteKey?: string;
};

/** Map pipeline alert codes to interpretive health / water labels. */
export function mapAlertLabels(alert: AlertKind): HealthWaterLabels {
  switch (alert) {
    case "healthy":
      return { healthKey: "aou.health.stable", waterKey: "aou.water.low" };
    case "water_attention":
      return { healthKey: "aou.health.watch", waterKey: "aou.water.attention" };
    case "vigor_attention":
      // SCIENCE_LOCKS §3.2: vigor_attention = management / possible nutrient — NOT biotic.
      // Biotic is only possible_biotic_stress (§4), shown separately in AouProfilePanel.
      return {
        healthKey: "aou.health.lowVigor",
        waterKey: "aou.water.moderate",
        noteKey: "aou.note.vigorAttention",
      };
    case "bare":
      return { healthKey: "aou.health.bare", waterKey: "aou.water.na" };
    default:
      return { healthKey: "aou.health.unclear", waterKey: "aou.water.unclear" };
  }
}
