import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { publicUrl } from "../lib/publicUrl";
import ReadingStatus from "../components/ReadingStatus";
import KhareefCalendar from "../components/KhareefCalendar";

export default function Home() {
  const { t, i18n } = useTranslation();
  const { locale = "en" } = useParams();
  const base = `/${locale}`;
  const ar = i18n.language.startsWith("ar");
  const text = (a: string, e: string) => ar ? a : e;
  const areas = [
    ["salalah-plain", "سهل صلالة", "Salalah plain"],
    ["qara", "جبال القرا", "Jabal Qara"],
    ["najd", "النجد", "Najd"],
  ];
  return (
    <div className="space-y-6">
      <section className="grid overflow-hidden rounded-3xl bg-crop-700 text-white md:grid-cols-[1.2fr_1fr]">
        <div className="self-center p-6 sm:p-10">
          <h1 className="text-3xl font-bold leading-snug sm:text-4xl">
            {text("أين يزداد اخضرار ظفار؟", "Where is Dhofar getting greener?")}
          </h1>
          <p className="mt-3 leading-7 text-green-50">
            {text("اختر منطقة لعرض آخر صورة متاحة على الخريطة، ثم قارنها بالصورة السابقة لترى أين زاد الاخضرار أو انخفض.",
              "Choose an area to see its latest greenness map. Compare it with the previous image to see where vegetation became greener or less green.")}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {areas.map(([id, a, e]) => <Link key={id} to={base + "/map?region=" + id}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-4 font-bold text-crop-700 hover:bg-green-100 focus-visible:outline-white">
              {text(a,e)} <span aria-hidden="true">{ar ? "←" : "→"}</span>
            </Link>)}
          </div>
          <p className="mt-4 text-sm text-green-100">{text("الرصد يشمل أجزاءً من هذه المناطق فقط.", "Study areas cover parts of these regions only.")}</p>
        </div>
        <figure className="relative min-h-40">
          <img src={publicUrl("previews/39QZV_20260313_truecolor_wheatseason_Thumrait.png")}
            alt={t("home.naturalImage")} className="absolute inset-0 h-full w-full object-cover" />
          <figcaption className="absolute bottom-3 start-3 rounded-lg bg-black/75 px-3 py-2 text-xs">
            {text("ثمريت · صورة أرشيفية · ١٣ مارس ٢٠٢٦", "Thumrait · Archive image · 13 Mar 2026")}
          </figcaption>
        </figure>
      </section>
      <nav aria-label={text("طرق الاستكشاف", "Explore the observatory")} className="grid gap-3 sm:grid-cols-3">
        {[
          ["analysis", text("هل موقعي مشمول؟", "Is my site covered?"), text("أدخل الإحداثيات للتحقق من تغطية عينات الرصد الزراعي.", "Check a point against the agricultural monitoring samples.")],
          ["guide", text("كيف أفهم النتائج؟", "How do I read the results?"), text("تعرّف على الألوان ومتى لا تكفي الصورة للحكم.", "Learn the colors and when an image is inconclusive.")],
          ["gallery", text("تصفّح صور الأقمار", "Browse satellite images"), text("شاهد صورًا من تواريخ مختلفة واطّلع على مصادرها.", "Explore images from different dates and their sources.")],
        ].map(([path, title, note]) => <Link key={path} to={base + "/" + path} className="rounded-2xl border border-sand-200 bg-white p-5 hover:border-crop-600">
          <span className="flex justify-between gap-2 text-lg font-bold text-crop-700">{title}<span aria-hidden="true">{ar ? "←" : "→"}</span></span>
          <span className="mt-1 block text-sm leading-6 text-sand-800">{note}</span>
        </Link>)}
      </nav>
      <details className="rounded-2xl border border-sand-200 bg-white px-5 py-2">
        <summary className="cursor-pointer font-semibold text-crop-700">{text("متى تحدّثت عينات الرصد الزراعي؟", "When were the agricultural samples updated?")}</summary>
        <ReadingStatus />
      </details>
      <KhareefCalendar />

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
          <h2 className="mb-2 text-lg font-semibold text-crop-700">{t("home.agroTitle")}</h2>
          <p className="text-sm leading-relaxed text-sand-800/90">{t("home.agroBody")}</p>
        </div>
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
          <h2 className="mb-2 text-lg font-semibold text-crop-700">{t("home.restoTitle")}</h2>
          <p className="text-sm leading-relaxed text-sand-800/90">{t("home.restoBody")}</p>
        </div>
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
          <h2 className="mb-2 text-lg font-semibold text-crop-700">{t("home.whyTitle")}</h2>
          <p className="text-sm leading-relaxed text-sand-800/90">{t("home.whyBody")}</p>
        </div>
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
          <h2 className="mb-2 text-lg font-semibold text-crop-700">{t("home.seasonTitle")}</h2>
          <p className="text-sm leading-relaxed text-sand-800/90">{t("home.seasonBody")}</p>
        </div>
      </section>
    </div>
  );
}
