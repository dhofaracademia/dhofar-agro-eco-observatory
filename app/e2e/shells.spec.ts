import { test, expect } from '@playwright/test';

for (const lang of ['ar','en']) test('language before JavaScript ' + lang, async ({ page }, info) => {
  await page.setViewportSize({width:375,height:812});
  const response = await page.request.get('/' + lang + '/index.html');
  const html = await response.text();
  expect(html).toContain('<html lang="' + lang + '" dir="' + (lang === 'ar' ? 'rtl' : 'ltr') + '">');
  expect(html).toContain('property="og:title" content="' + (lang === 'ar' ? 'مرصد ظفار' : 'Dhofar Agro'));
  await page.goto('/' + lang + '/guide');
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  await expect(page.locator('main h1')).toBeVisible();
  await page.screenshot({path:info.outputPath('shell-' + lang + '.png'), fullPage:true});
});
