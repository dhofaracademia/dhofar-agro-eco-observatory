import { useTranslation } from 'react-i18next';
import strings from '../i18n/locales/Consistency.json';
import { useEvidence } from './SeasonEvidence';
type Report = {tables:Record<string,{year:number}>; units:Record<string,{
  matches:number;compared:number;maps:Record<string,boolean>;
  stability:{unstable:boolean|null;flip_rate:number|null};
}>};
export function Consistency({id}:{id:string}) {
  const {i18n}=useTranslation();
  const ar=i18n.language.startsWith('ar');
  const s=strings[ar?'ar':'en'];
  const locale=ar?'ar-OM-u-nu-arab':'en-GB';
  const num=new Intl.NumberFormat(locale,{useGrouping:false});
  const data=useEvidence<Report>('validation/external_agreement.json');
  const row=data?.units[id];
  if (!row || !data) return null;
  const {unstable,flip_rate}=row.stability;
  return <section data-testid="consistency" className="my-3 rounded-xl border border-sand-200 p-4 text-sm leading-6">
    <h4 className="font-semibold">{s.title}</h4>
    <p>{s.maps}: {row.compared ? <bdi dir="ltr">{num.format(row.matches)}/{num.format(row.compared)}</bdi> : s.missing}
      {' · '}{s.stability}: {unstable===null?s.missing:unstable?s.low:s.high}</p>
    <details><summary className="cursor-pointer font-semibold text-crop-700">{s.more}</summary>
      <p>{s.note}</p>
      {Object.entries(data.tables).map(([name,t])=><p key={name}><bdi>{name} {num.format(t.year)}</bdi>: {row.maps[name]===undefined?s.missing:row.maps[name]?s.yes:s.no}</p>)}
      {flip_rate!==null && <p>{s.flip}: {flip_rate.toLocaleString(locale,{style:'percent',maximumFractionDigits:1})}</p>}
    </details>
  </section>;
}
