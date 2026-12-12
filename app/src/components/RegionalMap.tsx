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
const unknown = { color: "#78716c", ar: "بيانات غير كافية", en: "Insufficient data" };
const latest = [
  { color: "#166534", ar: "اخضرار مرتفع", en: "High greenness" },
  { color: "#65a30d", ar: "اخضرار متوسط", en: "Moderate greenness" },
  { color: "#d9c85b", ar: "اخضرار منخفض", en: "Low greenness" },
  { color: "#d6c3a3", ar: "اخضرار منخفض جدًا", en: "Very low greenness" },
  unknown,
];
const differences = [
  { color: "#166534", ar: "زاد الاخضرار", en: "Greenness increased" },
  { color: "#e7dfcb", ar: "تغيّر محدود", en: "Little change" },
  { color: "#b45309", ar: "انخفض الاخضرار", en: "Greenness decreased" },
  unknown,
];
function category(value: number | null | undefined, change: boolean) {
  if (value == null || !Number.isFinite(value)) return unknown;
  if (change) return differences[value > 0.05 ? 0 : value < -0.05 ? 2 : 1];
  return latest[value > 0.5 ? 0 : value > 0.3 ? 1 : value > 0.18 ? 2 : 3];
}

export default function RegionalMap() {
  const { i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const txt = (a: string, e: string) => ar ? a : e;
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
  return <section className="space-y-4 rounded-2xl border border-sand-200 bg-white p-4" aria-label={txt("الرصد الإقليمي", "Regional monitoring")}>
    <p className="leading-7">{txt("اختر المنطقة وما تريد رؤيته، ثم اضغط على مربع ملوّن لفهم قراءته.", "Choose an area and a view, then tap a colored square to read its result.")}</p>
    <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
      <label className="flex flex-col gap-1 text-sm font-semibold">{txt("منطقة الرصد", "Study area")}
        <select value={selected} disabled={!boundaries} onChange={e => update("region", e.target.value)} className="min-h-12 w-full min-w-0 rounded-xl border border-sand-300 bg-white px-3 text-base">
          {boundaries?.features.map(f => <option key={f.properties.id} value={f.properties.id}>{ar ? f.properties.name_ar : f.properties.name_en}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">{txt("ماذا تريد أن ترى؟", "What would you like to see?")}
        <select value={change ? "change" : "greenness"} onChange={e => update("view", e.target.value)} className="min-h-12 w-full min-w-0 rounded-xl border border-sand-300 bg-white px-3 text-base">
          <option value="greenness">{txt("الاخضرار في آخر صورة", "Greenness in the latest image")}</option>
          <option value="change">{txt("التغيّر بين صورتين", "Change between two images")}</option>
        </select>
      </label>
      <button disabled={loading} onClick={() => setRevision(v => v+1)} className="min-h-12 self-end rounded-xl bg-crop-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{txt("تحقق من التحديثات", "Check for updates")}</button>
    </div>
    <div aria-live="polite">
      {loading && <p>{txt("جارٍ تحميل التغطية…", "Loading coverage…")}</p>}
      {error && <p role="alert">{txt("تعذّر تحميل قراءات متوافقة مع الحدود. حاول مجددًا.", "Could not load readings matching these boundaries. Please retry.")}</p>}
      {!loading && !error && !reading && <p>{txt("النطاق مضاف. لم تُنشر أول قراءة له بعد؛ الحدود المعروضة لا تعني توافر قياسات.", "Study area added. Its first reading has not been published; displayed boundaries do not imply measurements are available.")}</p>}
      {failed && <p className="text-amber-900">{txt("تعذّر آخر تحديث آلي. نعرض آخر نتيجة منشورة إن توفرت.", "The last automatic update failed. The last published result is shown when available.")}</p>}
      {statusUnknown && <p>{txt("تعذّر التحقق من حالة التحديث الآلي. راجع تاريخ الصورة.", "Update status is unavailable. Check the image date.")}</p>}
      {reading && change && !canCompare && <p className="rounded-xl bg-amber-50 p-3">{txt("لا تتوفر صورتان واضحتان للمقارنة. الرمادي لا يعني أن الاخضرار انخفض.", "No comparable observations. Grey does not mean greenness decreased.")} <button className="font-bold underline" onClick={() => update("view", "greenness")}>{txt("اعرض آخر صورة", "Show latest image")}</button></p>}
      {stale && <p className="text-amber-900">{txt("الصورة أقدم من أسبوعين؛ لا تمثل الحالة الحالية بالضرورة.", "This image is over two weeks old and may not represent current conditions.")}</p>}
    </div>
    {reading && <div className="flex flex-wrap gap-x-7 gap-y-2 rounded-xl bg-sand-50 p-3 text-sm" aria-live="polite">
      {change && reading.previous_date && <p>{txt("الصورة السابقة", "Previous image")} <bdi dir="ltr" className="font-bold">{reading.previous_date}</bdi></p>}
      <p>{txt("آخر صورة", "Latest image")} <bdi dir="ltr" className="font-bold">{reading.date}</bdi></p>
      <p>{txt("الجزء الواضح من آخر صورة", "Clear in latest image")} <strong>{number(reading.clear_fraction*100)}%</strong></p>
      <p>{txt("مساحة الدراسة", "Study area")} <strong>{number(reading.area_km2)} {txt("كم²", "km²")}</strong></p>
    </div>}
    {reading && <div>
      <h2 className="mb-2 font-semibold text-crop-700">{txt("معنى الألوان وعدد المربعات", "Map colors and square counts")}</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {bands.map(b => <li key={b.color} className="flex items-center gap-2">
          <span aria-hidden="true" style={{ backgroundColor: b.color }} className="size-4 shrink-0 rounded border border-black/10" />
          {txt(b.ar,b.en)} <strong>{number(counts.get(b) ?? 0)}</strong>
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
          title.textContent = txt(band.ar, band.en);
          const detail = document.createElement("p");
          detail.textContent = change && reading.previous_date
            ? txt("من ", "From ") + reading.previous_date + txt(" إلى ", " to ") + p.date
            : txt("تاريخ الصورة: ", "Image date: ") + p.date;
          content.append(title, detail);
          if (band !== unknown) {
            const metric = document.createElement("small");
            metric.textContent = (change ? txt("فرق مؤشر الاخضرار", "Greenness index difference") : txt("مؤشر الاخضرار", "Greenness index")) + ": " + value;
            content.append(metric);
          }
          const coverage = document.createElement("div");
          coverage.textContent = txt("وضوح آخر صورة هنا: ", "Clear in the latest image here: ") + number(p.clear_fraction*100) + "%";
          content.append(coverage);
          layer.bindPopup(content);
        }} />}
      </MapContainer>
    </div>
    <p className="text-sm">{txt("الحدود للدراسة فقط ولا تشمل كامل المنطقة. الأعداد تخص المربعات، لا المساحات أو عدد المزارع.", "Outlines cover only part of each region. Counts refer to grid squares, not land area or farms.")}</p>
    <p className="text-xs text-sand-800">{txt("تُفحص الصور يوميًا؛ الزر يجلب النتائج المنشورة ولا يطلب تصويرًا جديدًا. قد تحجب السحب أو الظلال بعض الأجزاء.", "Images are checked daily; this button retrieves published results, not a new satellite acquisition. Clouds or shadows may obscure parts of an area.")}</p>
    <p className="text-sm">{txt("كل خلية تلخص جزءًا من المنطقة، وليست حدود مزرعة. انخفاض الاخضرار قد يكون موسميًا؛ لا يثبت الجفاف أو تلف المحاصيل.", "Each cell summarizes part of the area, not a farm boundary. Lower greenness can be seasonal; it does not establish drought or crop damage.")}</p>
    <details className="text-sm"><summary className="cursor-pointer font-semibold">{txt("كيف حُسبت هذه القراءة؟", "How was this reading calculated?")}</summary>
      <p className="mt-2">{txt("صور Sentinel-2 مع استبعاد السحب والظلال والمياه. نأخذ عينة كل 60 مترًا، ونجمعها في خلايا بطول نحو 960 مترًا مقصوصة بحدود الدراسة. المساحة الواضحة تقدير من العينات، وليست مسحًا لكل بكسل أصلي. المقارنة تستخدم المواقع الواضحة المشتركة بين التاريخين، وتتطلب 50 عينة و50% تغطية على الأقل لكل خلية. ألوان التغيّر تستخدم حدًا وصفيًا ±0.05، وليست دلالة إحصائية أو إنذارًا زراعيًا.", "Sentinel-2 imagery excluding clouds, shadows and water. Samples every 60 m are grouped into approximately 960 m cells clipped to the study boundary. Clear area is estimated from samples, not every native pixel. Changes use the same clear locations on both dates, requiring at least 50 samples and 50% coverage per cell. Change colors use a descriptive ±0.05 threshold, not statistical significance or an agricultural alert.")}</p>
      {reading && <p>{txt("المساحة الواضحة تقديريًا", "Estimated clear area")}: {number(reading.estimated_clear_area_km2)} {txt("كم²", "km²")}</p>}
      {reading && <ul className="mt-2 break-all text-xs">{reading.sources.map(s => <li key={s.id}>{s.id}</li>)}</ul>}
      <p className="mt-2">Contains modified Copernicus Sentinel data. Source: Microsoft Planetary Computer.</p>
    </details>
  </section>;
}
