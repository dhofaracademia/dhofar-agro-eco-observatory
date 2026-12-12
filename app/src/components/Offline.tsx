import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { publicUrl } from '../lib/publicUrl';
import copy from '../i18n/locales/Offline.json';
export function Offline(){
  const {i18n}=useTranslation();
  const s=copy[i18n.language.startsWith('ar')?'ar':'en'];
  const [online,setOnline]=useState(navigator.onLine);
  const [status,set]=useState<'save'|'saving'|'ready'|'error'>(navigator.serviceWorker?.controller?'ready':'save');
  useEffect(()=>{
    const change=()=>setOnline(navigator.onLine);
    window.addEventListener('offline',change);
    window.addEventListener('online',change);
    return ()=>{window.removeEventListener('offline',change);window.removeEventListener('online',change)};
  },[]);
  if(!('serviceWorker' in navigator))return null;
  const save=async()=>{
    set('saving');
    try{
      const registration=await navigator.serviceWorker.register(publicUrl('sw.js'));
      const worker=registration.installing;
      if(worker)await new Promise<void>((resolve,reject)=>{
        const changed=()=>{
          if(worker.state==='redundant')reject();
          if(worker.state==='activated'||registration.active)resolve();
        };
        worker.addEventListener('statechange',changed);
        changed();
      });
      await navigator.serviceWorker.ready;
      set('ready');
    }catch{set('error')}
  };
  return <div className="my-3 text-sm" aria-live="polite" data-testid="offline">
    {!online?<p className="rounded-lg bg-amber-50 p-3">{s.offline}</p>:status==='ready'?<p>{s.ready}</p>:<>
      {status==='error'&&<p>{s.error}</p>}
      <button className="rounded-full border border-crop-700 px-4 py-3 font-semibold text-crop-700" disabled={status==='saving'} type="button" onClick={save}>{status==='saving'?s.saving:s.save}</button>
    </>}
  </div>;
}
