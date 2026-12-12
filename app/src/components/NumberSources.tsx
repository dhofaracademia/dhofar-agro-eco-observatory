import {useEffect,useState} from 'react';
import {useTranslation} from 'react-i18next';
import copy from '../i18n/locales/NumberSources.json';
import {getRelease} from '../lib/releaseData';
import {publicUrl} from '../lib/publicUrl';
import type {AouAlertProps} from '../lib/aou';

export default function NumberSources({reading:p}:{reading:AouAlertProps}) {
  const {i18n}=useTranslation();
  const ar=i18n.language.startsWith('ar');
  const s=copy[ar?'ar':'en'];
  const [release,setRelease]=useState<Awaited<ReturnType<typeof getRelease>>>();
  useEffect(()=>{
    let live=true;
    getRelease().then(r=>{if(live)setRelease(r)}).catch(()=>{if(live)setRelease(null)});
    return ()=>{live=false};
  },[]);
  if(!release || !p.aou_id) return null;
  const file=(path:string)=>publicUrl('data/'+release.path+'/'+path);
  const record=publicUrl('api/observations')+'?'+new URLSearchParams({release_id:release.release_id,aou_id:p.aou_id});
  const chip=p.aou_id==='AOU-NJ-000007' && p.date==='2026-12-08';
  const evidence=publicUrl('evidence/AOU-NJ-000007-2026-12-08/');
  const link=(href:string,text:string)=><a href={href} target="_blank" rel="noreferrer" className="font-semibold text-crop-700 underline underline-offset-4">{text}</a>;
  const fmt=new Intl.NumberFormat(ar?'ar-OM-u-nu-arab':'en-GB',{maximumFractionDigits:6});
  const rows:[string,string][]=[
    [s.registry,'aou/aou_registry.geojson'],[s.season,'decision/season_summary.json'],
    [s.controls,'controls/control_observations.json'],[s.history,'history/baseline.json'],
    [s.compare,'validation/external_agreement.json']
  ];
  return <details data-testid="number-sources" className="my-3 rounded-xl border border-sand-200 bg-white p-4 text-sm leading-6">
    <summary className="cursor-pointer font-bold text-crop-700">{s.title}</summary>
    <p className="my-2 break-all">{s.release} <bdi>{release.release_id}</bdi><br/><bdi>{p.aou_id}</bdi></p>
    <dl className="space-y-2">
      {(['ndvi','ndmi'] as const).map(k=>Number.isFinite(p[k])&&<div key={k} className="flex justify-between"><dt>{k.toUpperCase()}</dt><dd dir="ltr">{link(record,fmt.format(p[k]))}</dd></div>)}
      {p.valid_pixels!=null && p.footprint_pixels!=null && <div><dt>{s.valid}</dt><dd dir="ltr" className={ar?'text-right':''}>{link(record,fmt.format(p.valid_pixels)+' / '+fmt.format(p.footprint_pixels))}</dd></div>}
      {p.green_fraction!=null && <div><dt>{s.share}</dt><dd>{link(record,fmt.format(p.green_fraction*100)+'%')}</dd></div>}
    </dl>
    <ul className="mt-3 space-y-2 border-t border-sand-200 pt-3">
      <li>{link(file('aou/aou_observations.json'),s.record)}</li>
      {rows.map(([label,path])=>release.artifacts.includes(path)&&<li key={path}>{link(file(path),label)}</li>)}
      <li>{link(publicUrl('data/radar/series.json'),s.radar)}</li>
      <li>{link('https://github.com/dhofaracademia/dhofar-agro-eco-observatory/blob/3b56ff448eaf166daedfabac6e0dfa7d01b9ea2c/validation/methods.md',s.method)}</li>
      {p.product_id && <li>{link('https://planetarycomputer.microsoft.com/api/stac/v1/collections/sentinel-2-l2a/items/'+encodeURIComponent(p.product_id),s.scene)}</li>}
      {chip && <li className="flex flex-wrap gap-3">{link(evidence+'true-colour.png',s.rgb)}{link(evidence+'ndvi.png','NDVI')}{link(evidence+'pixels.tif',s.pixels)}</li>}
    </ul>
  </details>;
}
