import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export default function Coordinates({lat,lon}:{lat:number;lon:number}) {
  const { t } = useTranslation();
  const value = lat.toFixed(6) + ', ' + lon.toFixed(6);
  const [message, setMessage] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(value); setMessage('coords.copied'); }
    catch { setMessage('coords.manual'); }
  }
  return <div className="flex flex-wrap items-center gap-2">
    <bdi dir="ltr" className="select-all font-mono text-sm">{value}</bdi>
    <button type="button" className="min-h-11 px-2 text-crop-700 underline" onClick={copy}>{t('coords.copy')}</button>
    {message && <span role="status">{t(message)}</span>}
  </div>;
}
