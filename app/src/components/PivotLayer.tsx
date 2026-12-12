import { useTranslation } from 'react-i18next';
import strings from '../i18n/locales/PivotLayer.json';
import { GeoJSON } from 'react-leaflet';
import type { FeatureCollection } from 'geojson';
import { useEffect, useState } from 'react';
import { publicUrl } from '../lib/publicUrl';
export function PivotLayer() {
  const {i18n}=useTranslation();
  const ar=i18n.language.startsWith('ar');
  const [data,set]=useState<FeatureCollection>();
  useEffect(()=>{
    const abort=new AbortController();
    fetch(publicUrl('data/events/pivot_candidates.geojson'),{signal:abort.signal})
      .then(r=>r.json()).then(d=>{if (d.type==='FeatureCollection') set(d)}).catch(()=>{});
    return ()=>abort.abort();
  },[]);
  if (!data) return null;
  const fmt=new Intl.NumberFormat(ar?'ar-OM-u-nu-arab':'en-GB',{useGrouping:false});
  return <GeoJSON key={i18n.language} data={data} style={{className:'pivot-candidate',color:'#0369a1',dashArray:'5 3',fillOpacity:.08}}
    onEachFeature={(f,layer)=>{
      const node=document.createElement('span');
      node.textContent=f.properties.id+' · '+strings[ar?'ar':'en'].label+' '+f.properties.windows.map((y:number)=>fmt.format(y)).join(' · ');
      layer.bindPopup(node);
    }}/>;
}
