import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GeoJSON } from 'react-leaflet';
import type { FeatureCollection, Geometry } from 'geojson';
import { getRelease } from '../lib/releaseData';
import { publicUrl } from '../lib/publicUrl';

type Unit = {
  aou_id: string; change: 'greened'|'stable'|'declined'|'insufficient';
  monthly: Record<string,{median:number;n_obs:number}>;
  n_obs: {sep:number; nov_dec:number}; relative_delta:number|null;
  peak:number|null; last:number|null; drop:boolean; peak_date:string; last_date:string;
};
type Summary = {year:number; as_of:string; units:Unit[]; strong_current:string[]; new_units:string[]; majority_new:boolean};
type Controls = FeatureCollection<Geometry, {active:boolean; id:string}>;
const cache = new Map<string,Promise<unknown>>();

function useEvidence<T>(path:string, enabled=true) {
  const [result, set] = useState<T|null>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    if (!cache.has(path)) cache.set(path, getRelease().then(async release => {
      if (!release) throw Error();
      // Older immutable snapshots can only use a matching, version-checked supplement.
      const prefix = release.artifacts?.includes(path) ? release.path + '/' : '';
      const response = await fetch(publicUrl('data/' + prefix + path));
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data.release_id !== release.release_id) throw Error();
      return data;
    }));
    cache.get(path)!.then(data => { if (active) set(data as T); }).catch(() => {
      cache.delete(path);
      if (active) set(null);
    });
    return () => { active = false; };
  }, [path, enabled]);
  return result;
}

export function ControlLayer({visible}: {visible:boolean}) {
  const controls = useEvidence<Controls>('controls/control_observations.json', visible);
  const {i18n} = useTranslation();
  const ar = i18n.language === 'ar';
  if (!controls || !visible) return null;
  return <GeoJSON key={i18n.language} data={controls} filter={f => f.properties.active}
    style={{color:'#4338ca',weight:2,fillOpacity:.4,className:'desert-control'}}
    onEachFeature={(f, layer) => {
      const label = document.createElement('span');
      label.textContent = (ar ? 'مرجع صحراوي — ليس مزرعة' : 'Control — not a farm') + ' · ' + f.properties.id;
      layer.bindPopup(label);
    }}/>;
}

export function SeasonEvidence({id}: {id?:string}) {
  const data = useEvidence<Summary>('decision/season_summary.json');
  const {i18n} = useTranslation();
  const ar = i18n.language === 'ar';
  const t = (a:string,e:string) => ar ? a : e;
  const num = (v:number) => v.toLocaleString(ar?'ar-OM':'en-GB',{maximumFractionDigits:4,useGrouping:false});
  const date = (value:string, monthOnly=false) => new Intl.DateTimeFormat(ar ? 'ar-OM-u-nu-arab' : 'en-GB', {
    month: 'short', year: 'numeric', day: monthOnly ? undefined : 'numeric', timeZone: 'Asia/Muscat',
  }).format(new Date(monthOnly ? value + '-01' : value));
  if (!data) return data === null ? <p role="status">{t('ملخص الموسم غير متاح لهذا الإصدار.','No seasonal summary for this release.')}</p> : null;
  const strong = data.strong_current.length;
  const recent = data.strong_current.filter(key => data.new_units.includes(key)).length;
  if (!id) return <p className="rounded-xl bg-sand-50 p-3 text-sm leading-6" data-testid="season-note">
    {t('رصد ', 'Observation ')}<bdi>{date(data.as_of)}</bdi> · {t('وحدات ظهرت لأول مرة هذا الموسم: ', 'First detected this season: ')}{num(data.new_units.length)}.
    {data.majority_new && ' ' + t(
      `تأتي غالبية الإشارات القوية في آخر رصد من وحدات جديدة (${num(recent)} من ${num(strong)}). لا يثبت ذلك زيادة موسمية.`,
      `Most strong signals in the latest observation come from newly detected units (${num(recent)} of ${num(strong)}). This does not establish a seasonal increase.`)}
  </p>;
  const u = data.units.find(r => r.aou_id === id);
  if (!u) return null;
  const labels = {
    greened:t('ازداد الاخضرار','Greened'), stable:t('مستقر','Stable'),
    declined:t('تراجع الاخضرار','Declined'), insufficient:t('المشاهدات غير كافية','Not enough observations'),
  };
  return <section data-testid="season-evidence" className="my-3 space-y-2 rounded-xl bg-sand-50 p-4 text-sm leading-6">
    <h4 className="font-bold text-crop-700">{t('مقارنة الموسم بالفترة السابقة','Season vs earlier window')} · {num(data.year)}</h4>
    <p><strong>{labels[u.change]}</strong> · {t('سبتمبر','September')} ({num(u.n_obs.sep)}) / {t('نوفمبر وديسمبر','November–December')} ({num(u.n_obs.nov_dec)})</p>
    <p>{t('نحتاج إلى ثلاث مشاهدات واضحة على الأقل في كل فترة.','Each window needs at least three clear observations.')}</p>
    {u.drop && u.peak !== null && u.last !== null && <p>
      {t('من الذروة إلى آخر رصد واضح: ','Peak to last clear observation: ')}
      <bdi dir="ltr">{num(u.peak)} → {num(u.last)}</bdi> ({u.peak_date && date(u.peak_date)} / {u.last_date && date(u.last_date)}).
      {' '}{t('قد يرتبط الانخفاض بالحصاد أو توقف الري أو بتغيّر موسمي. قارن بالرصد القادم قبل الحكم.','Harvest, paused irrigation or seasonal change are possible. Compare the next observations before drawing conclusions.')}
    </p>}
    <details><summary className="cursor-pointer font-semibold">{t('الوسيط الشهري والمقارنة بالصحراء','Monthly medians and desert comparison')}</summary>
      <p>{t('تغيّر مؤشر الاخضرار مقارنةً بالمرجع الصحراوي في الأيام المشتركة: ','NDVI change minus desert change on shared dates: ')}
        {u.relative_delta === null ? labels.insufficient : <bdi>{num(u.relative_delta)}</bdi>}</p>
      <p>{t('القيمة الموجبة تعني أن التغيّر أعلى من المرجع. حدّ التغيّر الوصفي: ','Positive means more change toward green than the reference. Descriptive threshold: ')}±{num(.04)}</p>
      {Object.entries(u.monthly).map(([month,m]) => <p key={month}><bdi>{date(month,true)}</bdi> · {num(m.median)} · {t('عدد القراءات: ','Readings: ')}{num(m.n_obs)}</p>)}
      <p>{t('تقدير تجريبي من الأقمار فقط، لم يُتحقق منه ميدانيًا.','Provisional, satellite only, not independently validated.')}</p>
    </details>
  </section>;
}
