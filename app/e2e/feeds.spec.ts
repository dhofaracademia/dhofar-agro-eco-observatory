import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

for (const lang of ['ar','en']) test('feeds at 375px ' + lang, async ({page}, info) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/' + lang + '/analysis');
  const id = JSON.parse(readFileSync('public/data/aou/aou_registry.geojson','utf8')).features[0].properties.aou_id;
  await page.getByLabel(lang === 'ar' ? 'أو اختر منطقة رصد متاحة' : 'Or choose an available monitoring area').selectOption(id);
  const panel = page.getByTestId('feeds').first();
  await expect(panel).toBeVisible();
  await expect(panel).not.toBeEmpty();
  await panel.evaluate(el => el.scrollIntoView({block:'center'}));
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const feed=await page.request.get('/data/feeds/'+id+'.json');
  expect((await feed.json()).aou_id).toBe(id);
  const rss=await page.request.get('/data/feeds/'+id+'.rss');
  expect(await rss.text()).toContain('<rss version="2.0">');
  await page.screenshot({path:info.outputPath('feeds-'+lang+'.png')});
});
