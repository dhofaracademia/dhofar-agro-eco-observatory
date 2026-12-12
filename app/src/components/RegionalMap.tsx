import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import L from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { useTranslation } from "react-i18next";
import { publicUrl } from "../lib/publicUrl";

type Boundary = Feature<Geometry, { id: string; name_ar: string; name_en: string }>;
type Cell = Feature<Geometry, { id: string; ndvi: number | null; ndmi: number | null; ndvi_change: number | null; date: string; previous_date: string | null; clear_fraction: number }>;
type Observation = { region_id: string; date: string; previous_date: string | null; area_km2: number; estimated_clear_area_km2: number; clear_fraction: number; cells: Cell[]; sources: { id: string; datetime: string }[] };
type Observations = { generated_at: string; boundary_sha256: string; regions: Observation[] };

function FitRegion({ feature }: { feature: Boundary }) {
  const map = useMap();
  useEffect(() => { map.fitBounds(L.geoJSON(feature).getBounds(), { padding: [20, 20], animate: false }); }, [feature, map]);
  return null;
}
// Both the legend and the popup use the same categories as the map.
const unknown = { color: "#78716c", label: 'evidence.insufficientData' };
const latest = [
  { color: "#166534", label: 'evidence.highGreenness' },
  { color: "#65a30d", label: 'evidence.moderateGreenness' },
  { color: "#d9c85b", label: 'evidence.lowGreenness' },
  { color: "#d6c3a3", label: 'evidence.veryLowGreenness' },
  unknown,
];
const differences = [
  { color: "#166534", label: 'evidence.greennessIncreased' },
  { color: "#e7dfcb", label: 'evidence.littleChange' },
  { color: "#b45309", label: 'evidence.greennessDecreased' },
  unknown,
];
function category(value: number | null | undefined, change: boolean) {
  if (value == null || !Number.isFinite(value)) return unknown;
  if (change) return differences[value > 0.05 ? 0 : value < -0.05 ? 2 : 1];
  return latest[value > 0.5 ? 0 : value > 0.3 ? 1 : value > 0.18 ? 2 : 3];
}

export default function RegionalMap() {
  const { i18n, t } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const [boundaries, setBoundaries] = useState<FeatureCollection<Geometry, Boundary["properties"]> | null>(null);
  const [observations, setObservations] = useState<Observations | null>(null);
  const [params, setParams] = useSearchParams();
  const requested = params.get("region");
  const selected = boundaries?.features.find(f => f.properties.id === requested)?.properties.id
    ?? boundaries?.features[0]?.properties.id ?? "salalah-plain";
  const change = params.get("view") === "change";
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [statusUnknown, setStatusUnknown] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(false); setStatusUnknown(false); setFailed(false); setObservations(null);
      try {
        const options = { signal: controller.signal, cache: "no-cache" as RequestCache };
        const br = await fetch(publicUrl("data/regions/boundaries.geojson"), options);
        if (!br.ok) throw new Error("Boundaries unavailable");
        const raw = await br.text();
        const b = JSON.parse(raw);
        if (b.type !== "FeatureCollection" || !b.features?.length) throw new Error("Invalid boundaries");
        setBoundaries(b);
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
        const hash = Array.from(new Uint8Array(digest)).map(n => n.toString(16).padStart(2,"0")).join("");
        const response = await fetch(publicUrl("data/regions/observations.json"), options);
        if (response.status === 404) { setObservations(null); }
        else {
          if (!response.ok) throw new Error("Observations unavailable");
          const data = await response.json();
          if (data.schema_version !== 1 || !Array.isArray(data.regions) || data.boundary_sha256 !== hash) throw new Error("Observation/boundary version mismatch");
          setObservations(data);
        }
        try {
          const status = await fetch(publicUrl("data/regions/status.json"), options);
          const state = status.ok ? (await status.json()).status : null;
          if (controller.signal.aborted) return;
          setFailed(state === "failed");
          setStatusUnknown(state !== "failed" && state !== "success");
        } catch {
          if (!controller.signal.aborted) setStatusUnknown(true);
        }
      } catch (e) {
        if (!controller.signal.aborted) { setError(true); setObservations(null); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [revision]);
  const feature = boundaries?.features.find(f => f.properties.id === selected);
  const reading = observations?.regions.find(r => r.region_id === selected);
  const bands = change ? differences : latest;
  const valueOf = (p: Cell["properties"]) => change
    ? (reading?.previous_date ? p.ndvi_change : null) : p.ndvi;
  const counts = new Map<typeof unknown, number>();
  for (const cell of reading?.cells ?? []) {
    const band = category(valueOf(cell.properties), change);
    counts.set(band, (counts.get(band) ?? 0) + 1);
  }
  const canCompare = reading?.previous_date && (reading.cells.length > (counts.get(unknown) ?? 0));
  const stale = reading ? Date.now() - Date.parse(reading.date) > 14*86400000 : false;
  const number = (n: number) => n.toLocaleString(ar ? "ar-OM" : "en", { maximumFractionDigits: 1 });
  return <section className="space-y-4 rounded-2xl border border-sand-200 bg-white p-4" aria-label={t('evidence.regionalMonitoring')}>
    <p className="leading-7">{t('evidence.chooseAnAreaAndAView')}</p>
    <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
      <label className="flex flex-col gap-1 text-sm font-semibold">{t('evidence.studyArea')}
        <select value={selected} disabled={!boundaries} onChange={e => update("region", e.target.value)} className="min-h-12 w-full min-w-0 rounded-xl border border-sand-300 bg-white px-3 text-base">
          {boundaries?.features.map(f => <option key={f.properties.id} value={f.properties.id}>{ar ? f.properties.name_ar : f.properties.name_en}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">{t('evidence.whatWouldYouLikeToSee')}
        <select value={change ? "change" : "greenness"} onChange={e => update("view", e.target.value)} className="min-h-12 w-full min-w-0 rounded-xl border border-sand-300 bg-white px-3 text-base">
          <option value="greenness">{t('evidence.greennessInTheLatestImage')}</option>
          <option value="change">{t('evidence.changeBetweenTwoImages')}</option>
        </select>
      </label>
      <button disabled={loading} onClick={() => setRevision(v => v+1)} className="min-h-12 self-end rounded-xl bg-crop-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t('evidence.checkForUpdates')}</button>
    </div>
    <div aria-live="polite">
      {loading && <p>{t('evidence.loadingCoverage')}</p>}
      {error && <p role="alert">{t('evidence.couldNotLoadReadingsMatchingThese')}</p>}
      {!loading && !error && !reading && <p>{t('evidence.studyAreaAddedItsFirstReading')}</p>}
      {failed && <p className="text-amber-900">{t('evidence.theLastAutomaticUpdateFailedThe')}</p>}
      {statusUnknown && <p>{t('evidence.updateStatusIsUnavailableCheckThe')}</p>}
      {reading && change && !canCompare && <p className="rounded-xl bg-amber-50 p-3">{t('evidence.noComparableObservationsGreyDoesNot')} <button className="font-bold underline" onClick={() => update("view", "greenness")}>{t('evidence.showLatestImage')}</button></p>}
      {stale && <p className="text-amber-900">{t('evidence.thisImageIsOverTwoWeeks')}</p>}
    </div>
    {reading && <div className="flex flex-wrap gap-x-7 gap-y-2 rounded-xl bg-sand-50 p-3 text-sm" aria-live="polite">
      {change && reading.previous_date && <p>{t('evidence.previousImage')} <bdi dir="ltr" className="font-bold">{reading.previous_date}</bdi></p>}
      <p>{t('evidence.latestImage')} <bdi dir="ltr" className="font-bold">{reading.date}</bdi></p>
      <p>{t('evidence.clearInLatestImage')} <strong>{number(reading.clear_fraction*100)}%</strong></p>
      <p>{t('evidence.studyAreaLabel')} <strong>{number(reading.area_km2)} {t('evidence.km')}</strong></p>
    </div>}
    {reading && <div>
      <h2 className="mb-2 font-semibold text-crop-700">{t('evidence.mapColorsAndSquareCounts')}</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {bands.map(b => <li key={b.color} className="flex items-center gap-2">
          <span aria-hidden="true" style={{ backgroundColor: b.color }} className="size-4 shrink-0 rounded border border-black/10" />
          {t(b.label)} <strong>{number(counts.get(b) ?? 0)}</strong>
        </li>)}
      </ul>
    </div>}
    <div className="h-[22rem] overflow-hidden rounded-xl border border-sand-200 sm:h-[30rem]">
      <MapContainer center={[17.5,54]} zoom={8} scrollWheelZoom={false}>
        <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {feature && <FitRegion feature={feature} />}
        {feature && <GeoJSON key={`boundary-${selected}`} data={feature} style={{color:"#245530",weight:3,fillOpacity:0.03}} />}
        {reading && <GeoJSON key={`${selected}-${observations?.generated_at}-${change}-${ar}`} data={{type:"FeatureCollection", features:reading.cells} as FeatureCollection} style={f => ({weight:0.3,color:"#fff",fillOpacity:0.7,fillColor:category(f ? valueOf(f.properties) : null, change).color})} onEachFeature={(f, layer) => {
          const p = f.properties;
          const content = document.createElement("div");
          content.dir = ar ? "rtl" : "ltr";
          const value = valueOf(p);
          const band = category(value, change);
          const title = document.createElement("strong");
          title.textContent = t(band.label);
          const detail = document.createElement("p");
          detail.textContent = change && reading.previous_date
            ? t('evidence.from') + reading.previous_date + t('evidence.to') + p.date
            : t('evidence.imageDate') + p.date;
          content.append(title, detail);
          if (band !== unknown) {
            const metric = document.createElement("small");
            metric.textContent = (change ? t('evidence.greennessIndexDifference') : t('evidence.greennessIndex')) + ": " + value;
            content.append(metric);
          }
          const coverage = document.createElement("div");
          coverage.textContent = t('evidence.clearInTheLatestImageHere') + number(p.clear_fraction*100) + "%";
          content.append(coverage);
          layer.bindPopup(content);
        }} />}
      </MapContainer>
    </div>
    <p className="text-sm">{t('evidence.outlinesCoverOnlyPartOfEach')}</p>
    <p className="text-xs text-sand-800">{t('evidence.imagesAreCheckedDailyThisButton')}</p>
    <p className="text-sm">{t('evidence.eachCellSummarizesPartOfThe')}</p>
    <details className="text-sm"><summary className="cursor-pointer font-semibold">{t('evidence.howWasThisReadingCalculated')}</summary>
      <p className="mt-2">{t('evidence.sentinel2ImageryExcludingCloudsShadows')}</p>
      {reading && <p>{t('evidence.estimatedClearArea')}: {number(reading.estimated_clear_area_km2)} {t('evidence.km')}</p>}
      {reading && <ul className="mt-2 break-all text-xs">{reading.sources.map(s => <li key={s.id}>{s.id}</li>)}</ul>}
      <p className="mt-2">{t('evidence.source')}</p>
    </details>
  </section>;
}
