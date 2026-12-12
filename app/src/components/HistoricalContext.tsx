import { useTranslation } from 'react-i18next';
import strings from '../i18n/locales/HistoricalContext.json';
import { useEvidence } from './SeasonEvidence';

type Baseline = { through:string; snapshot_release_id?:string; release_id:string; units:Record<string, {
  ndvi_prior?:number|null; ndvi_current?:number|null; change:'new_signal'|'greener'|'usual'|'less'|'insufficient'; years:number[]; n_obs:number; first_persistent:number|null;
}> };

export function HistoricalContext({id}:{id:string}) {
  const {i18n} = useTranslation();
  const ar = i18n.language.startsWith('ar');
  const s = strings[ar?'ar':'en'];
  const locale = ar?'ar-OM-u-nu-arab':'en-GB';
  const data = useEvidence<Baseline>('history/baseline.json');
  const u = data?.units[id];
  const fmt = new Intl.NumberFormat(locale,{useGrouping:false});
  if (data === undefined) return null;
  return <section data-testid="baseline" className="my-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6">
    <h4 className="font-semibold">{s.title}</h4>
    <p className="font-bold text-crop-700">{s[u?.change ?? 'insufficient']}
      {data && ' · ' + new Date(data.through).toLocaleDateString(locale,{month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Muscat'})}</p>
    {data?.snapshot_release_id && data.snapshot_release_id!==data.release_id && <p>{s.archive}</p>}
    {u && <p>{s.count}: {fmt.format(u.n_obs)}</p>}
    {u?.ndvi_prior!=null && u.ndvi_current!=null && <p>{s.prior}: {fmt.format(u.ndvi_prior)} · {s.now}: {fmt.format(u.ndvi_current)}</p>}
    {!!u?.years.length && <p>{s.years}: {u.years.map(y => fmt.format(y)).join(' · ')}</p>}
    {u?.first_persistent && <p>{s.first} {fmt.format(u.first_persistent)} · {s.limit}</p>}
    <p>{!u || u.change === 'insufficient' ? s.method : s.note}</p>
    <p className="font-bold">{s.tier}</p>
    <p>{s.review}</p>
    <p>{s.selection}</p>
  </section>;
}
