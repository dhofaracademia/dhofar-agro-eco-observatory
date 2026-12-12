import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync('public/data/aou/aou_registry.json','utf8')).units;
for (const lang of ['ar','en']) test('unit brief respects retained observations '+lang,async({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto('/'+lang+'/analysis');
  const panel=page.getByTestId('unit-brief');
  for(const row of rows){
    await page.locator('select[id$="-unit"]').first().selectOption(row.aou_id);
    const locale=lang==='ar'?'ar-OM-u-nu-arab':'en-GB';
    const share=row.green_fraction.toLocaleString(locale,{style:'percent',maximumFractionDigits:1});
    await expect(panel).toContainText(share);
    const retained=lang==='ar'?'آخر قراءة صالحة':'last usable reading';
    if(row.observation_role==='retained_last_good') await expect(panel).toContainText(retained);
    else await expect(panel).not.toContainText(retained);
    if(row.aou_id.endsWith('007') || row.aou_id.endsWith('001')){
      await panel.evaluate(el=>el.scrollIntoView({block:'center'}));
      await page.screenshot({path:info.outputPath('brief-'+row.aou_id+'-'+lang+'.png')});
    }
  }
});
