import { useTranslation } from 'react-i18next';
import strings from '../i18n/locales/Feeds.json';
import { publicUrl } from '../lib/publicUrl';
export function Feeds({id}:{id:string}) {
  const {i18n}=useTranslation();
  const s=strings[i18n.language.startsWith('ar')?'ar':'en'];
  const url=publicUrl('data/feeds/'+encodeURIComponent(id));
  return <section data-testid="feeds" className="rounded-xl border border-sand-200 p-4 text-sm">
    <div className="flex flex-wrap gap-4 font-semibold text-crop-700 underline">
      <a href={url+'.rss'}>{s.title} (RSS)</a>
      <a download href={url+'.json'}>{s.download} (JSON)</a>
    </div>
    <p className="mt-2">{s.help}</p>
  </section>;
}
