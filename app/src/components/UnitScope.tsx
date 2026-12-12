import { useTranslation } from 'react-i18next';
import copy from '../i18n/locales/Scope.json';

export default function UnitScope() {
  const {i18n} = useTranslation();
  const s = copy[i18n.language.startsWith('ar') ? 'ar' : 'en'];
  return <section data-testid="unit-scope" className="my-4 rounded-xl border border-sand-200 p-4 text-sm leading-6">
    <h4 className="font-bold text-crop-700">{s.can}</h4>
    <p>{s.yes}</p>
    <h4 className="mt-3 font-bold text-amber-950">{s.cannot}</h4>
    <p>{s.no}</p>
    <p className="mt-2 font-semibold text-crop-700">{s.action}</p>
  </section>;
}
