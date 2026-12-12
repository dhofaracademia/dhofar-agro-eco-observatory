import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
for(const lang of ['ar','en']) test('separate grid cells from monitoring units '+lang,async({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  const copy = (file:string)=>JSON.parse(readFileSync('src/i18n/locales/'+file+'.json','utf8'))[lang];
  await page.goto('/'+lang+'/analysis');
  await page.locator('select[id$="-unit"]').first().selectOption('AOU-NJ-000007');
  const scope=page.getByTestId('unit-scope');
  await expect(scope).toContainText(copy('Scope').cannot);
  await scope.evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('scope-'+lang+'.png')});
  await page.goto('/'+lang+'/map');
  await page.getByText(copy('Landing').maps).click();
  await expect(page.getByTestId('map-scope')).toHaveText(copy('Scope').unit);
  await page.getByTestId('grid-toggle').check();
  await expect(page.getByTestId('map-scope')).toHaveText(copy('Scope').grid);
  await expect(page.getByTestId('unit-scope')).toHaveCount(0);
});
