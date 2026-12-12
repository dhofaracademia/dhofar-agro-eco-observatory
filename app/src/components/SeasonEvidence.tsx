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

export function useEvidence<T>(path:string, enabled=true) {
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
  const {i18n,t} = useTranslation();
  if (!controls || !visible) return null;
  return <GeoJSON key={i18n.language} data={controls} filter={f => f.properties.active}
    style={{color:'#4338ca',weight:2,fillOpacity:.4,className:'desert-control'}}
    onEachFeature={(f, layer) => {
      const label = document.createElement('span');
      label.textContent = t('evidence.controlNotAFarm') + ' · ' + f.properties.id;
      layer.bindPopup(label);
    }}/>;
}

export function SeasonEvidence({id}: {id?:string}) {
  const data = useEvidence<Summary>('decision/season_summary.json');
  const {i18n,t} = useTranslation();
  const ar = i18n.language === 'ar';

  const num = (v:number) => v.toLocaleString(ar?'ar-OM':'en-GB',{maximumFractionDigits:4,useGrouping:false});
  const date = (value:string, monthOnly=false) => new Intl.DateTimeFormat(ar ? 'ar-OM-u-nu-arab' : 'en-GB', {
    month: 'short', year: 'numeric', day: monthOnly ? undefined : 'numeric', timeZone: 'Asia/Muscat',
  }).format(new Date(monthOnly ? value + '-01' : value));
  if (!data) return data === null ? <p role="status">{t('evidence.noSeasonalSummaryForThisRelease')}</p> : null;
  const strong = data.strong_current.length;
  const recent = data.strong_current.filter(key => data.new_units.includes(key)).length;
  if (!id) return <p className="rounded-xl bg-sand-50 p-3 text-sm leading-6" data-testid="season-note">
    {t('evidence.observation')}<bdi>{date(data.as_of)}</bdi> · {t('evidence.firstDetectedThisSeason')}{num(data.new_units.length)}.
    {strong === 1 && recent === 1 && ' ' + t('evidence.single')}
    {strong >= 3 && recent * 2 > strong && ' ' + t('evidence.majority',{recent:num(recent),strong:num(strong)})}
    {strong === 2 && ' ' + t('evidence.two',{recent:num(recent)})}
    <span className="mt-1 block">{t('evidence.releaseNote')}</span>
  </p>;
  const u = data.units.find(r => r.aou_id === id);
  if (!u) return null;
  const labels = {
    greened:t('evidence.greened'), stable:t('evidence.stable'),
    declined:t('evidence.declined'), insufficient:t('evidence.notEnoughObservations'),
  };
  return <section data-testid="season-evidence" className="my-3 space-y-2 rounded-xl bg-sand-50 p-4 text-sm leading-6">
    <h4 className="font-bold text-crop-700">{t('evidence.seasonVsEarlierWindow')} · {num(data.year)}</h4>
    <p><strong>{labels[u.change]}</strong> · {t('evidence.september')} ({num(u.n_obs.sep)}) / {t('evidence.novemberDecember')} ({num(u.n_obs.nov_dec)})</p>
    <p>{t('evidence.eachWindowNeedsAtLeastThree')}</p>
    {u.drop && u.peak !== null && u.last !== null && <p>
      {t('evidence.peakToLastClearObservation')}
      <bdi dir="ltr">{num(u.peak)} → {num(u.last)}</bdi> ({u.peak_date && date(u.peak_date)} / {u.last_date && date(u.last_date)}).
      {' '}{t('evidence.harvestPausedIrrigationOrSeasonalChange')}
    </p>}
    <details><summary className="cursor-pointer font-semibold">{t('evidence.monthlyMediansAndDesertComparison')}</summary>
      <p>{t('evidence.ndviChangeMinusDesertChangeOn')}
        {u.relative_delta === null ? labels.insufficient : <bdi>{num(u.relative_delta)}</bdi>}</p>
      <p>{t('evidence.positiveMeansMoreChangeTowardGreen')}±{num(.04)}</p>
      {Object.entries(u.monthly).map(([month,m]) => <p key={month}><bdi>{date(month,true)}</bdi> · {num(m.median)} · {t('evidence.readings')}{num(m.n_obs)}</p>)}
      <p>{t('evidence.provisionalSatelliteOnlyNotIndependentlyValidated')}</p>
    </details>
  </section>;
}
