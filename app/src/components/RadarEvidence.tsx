import { useTranslation } from 'react-i18next';
import strings from '../i18n/locales/RadarEvidence.json';
import { useEffect, useState } from 'react';
import { publicUrl } from '../lib/publicUrl';

type Row = {possible_irrigation?:boolean|null;id:string;date:string;orbit:number;direction:string;source:string;vv_db:number;vh_db:number;vh_vv:number};
let request:Promise<Row[]>|undefined;
export function StaleWarning({date}:{date?:string}) {
  const {i18n} = useTranslation();
  const ms = Date.parse(date+'T00:00:00+04:00');
  return Number.isFinite(ms) && Date.now() < ms+8*86400000 ? null :
    <p className="text-sm font-semibold text-amber-900">{strings[i18n.language.startsWith('ar')?'ar':'en'].stale}</p>;
}

export function RadarEvidence({id}:{id:string}) {
  const {i18n} = useTranslation();
  const ar = i18n.language.startsWith('ar');
  const s = strings[ar?'ar':'en'];
  const locale = ar?'ar-OM-u-nu-arab':'en-GB';
  const num = new Intl.NumberFormat(locale,{maximumFractionDigits:3});
  const day = (v:string) => new Date(v).toLocaleDateString(locale,{dateStyle:'medium',timeZone:'Asia/Muscat'});
  const [data,set] = useState<Row[]>();
  useEffect(() => {
    let active = true;
    request ??= fetch(publicUrl('data/radar/series.json')).then(r=>r.json()).then(d=>d.rows as Row[]);
    request.then(v=>{if(active)set(v)}).catch(()=>{request=undefined;if(active)set([])});
    return ()=>{ active=false; };
  },[]);
  if (!data) return null;
  const rows = data.filter(r => r.id === id);
  const last = rows[rows.length-1];
  if (!last) return <p>{s.empty}</p>;
  const series = rows.filter(r => r.orbit === last.orbit && r.direction === last.direction);
  return <section data-testid="radar" className="my-3 space-y-1 rounded-xl bg-sky-50 p-3 text-sm leading-6 text-sky-950">
    <h4 className="font-bold">{s.title} · {day(last.date)}</h4>
    <StaleWarning date={last.date}/>
    <p>{s.note}</p>
    {last.possible_irrigation && <p className="font-bold">{s.wetting}</p>}
    <details><summary className="cursor-pointer font-semibold">{s.details} · {num.format(last.orbit)}</summary>
      {series.slice(-12).reverse().map(r=><p key={r.source}>{day(r.date)}<br/>
        <bdi dir="ltr">VV {num.format(r.vv_db)} dB · VH {num.format(r.vh_db)} dB · VH/VV {num.format(r.vh_vv)}</bdi>
      </p>)}
    </details>
  </section>;
}
