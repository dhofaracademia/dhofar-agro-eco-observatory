import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const release=JSON.parse(readFileSync('public/data/latest_release.json','utf8'));
for(const lang of ['ar','en']) test('numbers are linked to the same release '+lang,async({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto('/'+lang+'/analysis');
  const select=page.locator('select[id$="-unit"]').first();
  await select.selectOption('AOU-NJ-000007');
  const panel=page.getByTestId('number-sources');
  await panel.locator('summary').click();
  await expect(panel.locator('a[href*="/api/observations"]').first()).toHaveAttribute('href','/api/observations?release_id='+release.release_id+'&aou_id=AOU-NJ-000007');
  const files=await panel.locator('a[href*="/data/releases/"]').evaluateAll(list=>list.map(a=>a.getAttribute('href')!));
  expect(files.length).toBeGreaterThanOrEqual(6);
  for(const file of files) expect(file.startsWith('/data/'+release.path+'/')).toBe(true);
  await panel.evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('sources-'+lang+'.png')});
  await select.selectOption('AOU-NJ-000009');
  await expect(panel.locator('a[href*="AOU-NJ-000007"]')).toHaveCount(0);
});
