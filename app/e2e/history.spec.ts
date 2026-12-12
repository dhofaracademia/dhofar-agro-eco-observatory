import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

for (const lang of ['ar','en']) test('history at 375px ' + lang, async ({page}, info) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/' + lang + '/analysis');
  const id = JSON.parse(readFileSync('public/data/aou/aou_registry.geojson','utf8')).features[0].properties.aou_id;
  await page.getByLabel(lang === 'ar' ? 'أو اختر منطقة رصد متاحة' : 'Or choose an available monitoring area').selectOption(id);
  const panel = page.getByTestId('baseline').first();
  await expect(panel).toBeVisible();
  const copy=JSON.parse(readFileSync('src/i18n/locales/HistoricalContext.json','utf8'))[lang];
  const unit=JSON.parse(readFileSync('public/data/history/baseline.json','utf8')).units[id];
  await expect(panel).toContainText(copy[unit.change]);
  await expect(panel).toContainText(copy.count);
  if(unit.first_persistent)await expect(panel).toContainText(copy.first);
  await panel.evaluate(el => el.scrollIntoView({block:'center'}));
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.screenshot({path:info.outputPath('history-'+lang+'.png')});
});
