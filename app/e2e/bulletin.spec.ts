import {test,expect} from '@playwright/test';
for(const lang of ['ar','en']) test('weekly bulletin '+lang,async({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto('/'+lang+'/analysis');
  await page.getByTestId('bulletin').click();
  await expect(page).toHaveURL(/\/bulletins\/[\w-]+\/(ar|en)\.html$/);
  expect(await page.evaluate(()=>document.contentType)).toBe('text/html');
  await expect(page.locator('html')).toHaveAttribute('lang',lang);
  await expect(page.locator('main p')).toHaveCount(4);
  const png=await page.request.get(page.url().replace('.html','.png'));
  expect(png.headers()['content-type']).toContain('image/png');
  await page.screenshot({path:info.outputPath('bulletin-'+lang+'.png'),fullPage:true});
});
