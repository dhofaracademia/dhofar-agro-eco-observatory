import { test, expect } from '@playwright/test';

for (const lang of ['ar','en']) test('language before JavaScript ' + lang, async ({ page }, info) => {
  await page.setViewportSize({width:375,height:812});
  const response = await page.request.get('/' + lang + '/guide');
  const html = await response.text();
  expect(html).toContain('<html lang="' + lang + '" dir="' + (lang === 'ar' ? 'rtl' : 'ltr') + '">');
  expect(html).toContain('property="og:title" content="' + (lang === 'ar' ? 'مرصد ظفار' : 'Dhofar Agro'));
  await page.goto('/' + lang + '/guide');
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  await expect(page.locator('main h1')).toBeVisible();
  await page.screenshot({path:info.outputPath('shell-' + lang + '.png'), fullPage:true});
});

test('Arabic input keeps copyable decimal coordinates',async ({page})=>{
  await page.goto('/ar/analysis');
  await page.getByLabel('اسم منطقة معروفة أو إحداثيات الموقع').fill('١٨٫٠١، ٥٣٫٨٠');
  await page.getByRole('button',{name:'افحص التغطية',exact:true}).click();
  await expect(page.getByText('18.010000, 53.800000')).toBeVisible();
  await expect(page.getByRole('button',{name:'نسخ الإحداثيات'})).toBeVisible();
});
