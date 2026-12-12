import {useTranslation} from 'react-i18next';
import copy from '../i18n/locales/UnitBrief.json';
import type {AouAlertProps} from '../lib/aou';

export default function UnitBrief({reading:p}:{reading:AouAlertProps}) {
  const {i18n}=useTranslation();
  const ar=i18n.language.startsWith('ar');
  const s=copy[ar?'ar':'en'];
  const locale=ar?'ar-OM-u-nu-arab':'en-GB';
  const date=new Date(p.date+'T12:00:00Z');
  const fraction=p.green_fraction;
  const retained=p.observation_role==='retained_last_good';
  const current=p.assessability==='assessable' && p.observation_role==='current_observation';
  if ((!current && !retained) || !Number.isFinite(date.getTime()) || !p.valid_pixels ||
      typeof fraction!=='number' || !Number.isFinite(fraction) || fraction<0 || fraction>1)
    return <p data-testid="unit-brief">{s.missing}</p>;
  const text=(retained?s.retained:s.current)
    .replace('{date}',date.toLocaleDateString(locale,{dateStyle:'long',timeZone:'Asia/Muscat'}))
    .replace('{share}',fraction.toLocaleString(locale,{style:'percent',maximumFractionDigits:1}));
  return <div data-testid="unit-brief" className={'rounded-xl p-4 '+(retained?'bg-amber-50 text-amber-950':'bg-crop-700 text-white')}>
    <p className="font-semibold leading-7">{text}</p>
    <p className="mt-2 text-sm leading-6">{s.threshold}</p>
  </div>;
}
