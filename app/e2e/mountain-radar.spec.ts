import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
for (const lang of ['ar','en']) test('mountain radar '+lang,async ({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto('/'+lang+'/map');
  await page.getByText(lang==='ar'?'خرائط العينات الزراعية ومواقع استعادة الغطاء النباتي':'Agricultural samples and restoration site maps').click();
  const mode=JSON.parse(readFileSync('src/i18n/locales/'+lang+'.json','utf8')).mode.restoration;
  await page.getByRole('button',{name:mode,exact:true}).click();
  const cards=page.getByTestId('radar');
  await expect(cards).toHaveCount(5);
  await expect(page.getByText('no_scl_clear_claim_pending_stac',{exact:true}).first()).not.toBeVisible();
  await cards.first().locator('summary').click();
  await expect(cards.first()).toContainText('VH/VV');
  await cards.first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('radar-'+lang+'.png')});
});
