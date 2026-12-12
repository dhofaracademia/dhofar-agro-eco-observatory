import { StaleWarning } from '../components/RadarEvidence';
import { useEffect, useState } from 'react';
import { COLORS } from '../lib/alertColors';
import { publicUrl } from '../lib/publicUrl';
import { getRelease } from '../lib/releaseData';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

type Tracker = { post_khareef_gate?: {window_end?: string}; seeding_recommendation?: string; asof_date?: string };
type Monitor = { observation_date?: string; last_checked_at?: string };

function useRecord<T>(path: string) {
  const [record, set] = useState<T>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(publicUrl(path), {signal: controller.signal, cache: 'no-cache'})
      .then(r => r.ok ? r.json() : null).then(data => { if (data && !controller.signal.aborted) set(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [path]);
  return record;
}

export default function Guide() {
  const { t } = useTranslation();
  const { locale = 'en' } = useParams();
  const [release, setRelease] = useState<string>();
  useEffect(() => { void getRelease().then(r => setRelease(r?.path)).catch(() => {}); }, []);
  const monitor = useRecord<Monitor>('data/meta/monitor_status.json');
  const tracker = useRecord<Tracker>('data/khareef/run_meta.json');
  const format = (value?: string, time = false) => value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-OM' : 'en-GB', {
      dateStyle: 'medium', timeZone: 'Asia/Muscat', ...(time ? {timeStyle:'short' as const} : {}),
    }).format(new Date(value)) : t('simple.unavailable');
  const end = tracker?.post_khareef_gate?.window_end;
  const closed = end && Date.now() >= Date.parse(end + 'T00:00:00+04:00') + 86400000;
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header><p className="text-sm font-semibold text-crop-700">{t('simple.noExpertise')}</p><h1 className="mt-2 text-3xl font-bold">{t('simple.guideTitle')}</h1><p className="mt-3 leading-relaxed">{t('simple.guideIntro')}</p><p className="mt-3 text-sm text-crop-700" role="status">{t('simple.freshness', {date: format(monitor?.observation_date), check: format(monitor?.last_checked_at, true)})}</p></header>
      <ol className="grid gap-4 sm:grid-cols-3">
        {['choose', 'read', 'act'].map((step, index) => <li key={step} className="rounded-2xl border border-sand-200 bg-white p-5"><span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-crop-600 text-white">{new Intl.NumberFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-GB').format(index + 1)}</span><h2 className="mt-3 font-semibold">{t(`simple.steps.${step}.title`)}</h2><p className="mt-2 text-sm leading-relaxed">{t(`simple.steps.${step}.body`)}</p></li>)}
      </ol>
      <Link className="inline-block rounded-full bg-crop-600 px-6 py-3 font-semibold text-white" to={`/${locale}/analysis`}>{t('explore.start')}</Link>
      <section>
        <h2 className="mb-4 text-xl font-semibold">{t('simple.colours')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {['healthy','water_attention','vigor_attention','bare','unclear'].map(key => <article key={key} className="rounded-xl border border-sand-200 bg-white p-4">
            <h3 className="flex items-center gap-3 font-semibold">
              <span aria-hidden="true" data-status={key} className="size-5 rounded border border-black/10" style={{background: COLORS[key]}}/>
              {t(`simple.labels.${key}`)}
            </h3>
            <p className="mt-2 text-sm leading-relaxed">{t(`simple.readings.${key}`)}</p>
            <p className="mt-3 border-t border-sand-100 pt-3 text-sm leading-relaxed text-crop-700">
              <strong>{t('simple.nextStep')}</strong> {t(`simple.actions.${key}`)}
            </p>
          </article>)}
        </div>
      </section>
      <section className="rounded-2xl bg-crop-700 p-5 leading-7 text-white">
        <h2 className="text-xl font-bold">{t('simple.mountainCompare.title')}</h2>
        <p className="my-3">{t('simple.mountainCompare.body')}</p>
        <p className="mb-4 text-green-50">
          {closed && t('simple.mountainCompare.closed', {date: format(end)})}
          {' '}{tracker?.seeding_recommendation === 'hold'
            ? t('simple.mountainCompare.hold', {date: format(tracker.asof_date)})
            : t('simple.mountainCompare.check')}
        </p>
        {tracker && <StaleWarning date={tracker.asof_date} />}
        <Link className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 font-semibold text-crop-700" to={`/${locale}/map?region=qara&view=change`}>{t('simple.mountainCompare.link')}</Link>
      </section>
      <section>
        <h2 className="mb-3 text-xl font-semibold">{t('simple.commonQuestions')}</h2>
        <div className="space-y-3">
          {['activity','official','frequency','authors','cite','aou','ndvi','ndmi','confidence','missing','updates','pests','mountains'].map(key =>
            <details key={key} className="rounded-xl border border-sand-200 bg-white p-4">
              <summary className="cursor-pointer font-semibold">{t(`simple.terms.${key}.title`)}</summary>
              <p className="mt-3 text-sm leading-relaxed">{t(`simple.terms.${key}.body`)}</p>
              {key === 'cite' && <div className="mt-3 flex flex-wrap gap-4 text-crop-700 underline">
                <a href={publicUrl('data/latest_release.json')}>{t('simple.manifest')}</a>
                {release && <a download href={publicUrl(`data/${release}/aou/aou_observations.json`)}>{t('simple.download')}</a>}
                <a href="https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice">{t('simple.licence')}</a>
              </div>}
            </details>)}
        </div>
      </section>
    </div>
  );
}
