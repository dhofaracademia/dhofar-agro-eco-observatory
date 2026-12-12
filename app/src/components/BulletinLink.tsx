import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getRelease } from '../lib/releaseData';
import { publicUrl } from '../lib/publicUrl';
import copy from '../i18n/locales/Bulletin.json';

export function BulletinLink() {
  const {i18n}=useTranslation();
  const lang=i18n.language.startsWith('ar')?'ar':'en';
  const [id,set]=useState('');
  useEffect(()=>{void getRelease().then(r=>set(r?.release_id??'')).catch(()=>{});},[]);
  return id ? <a data-testid="bulletin" className="inline-block rounded-xl bg-crop-700 px-5 py-3 font-semibold text-white"
      href={publicUrl('data/bulletins/'+id+'/'+lang+'.html')}>{copy[lang].link}</a> : null;
}
