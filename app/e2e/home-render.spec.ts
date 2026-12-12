import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const landing = JSON.parse(readFileSync('src/i18n/locales/Landing.json', 'utf8'));

for (const lang of ['ar', 'en'] as const) {
  test('home is readable before scripts and stays interactive ' + lang, async ({page}, info) => {
    await page.setViewportSize({width:375,height:812});
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const route = '/' + lang;
    const deepLink = await page.request.get(route + '/analysis');
    expect(await deepLink.text()).not.toContain('thumrait-20260313.webp');
    await page.route('**/*.js', request => request.abort());
    await page.goto(route);
    const title = page.locator('main h1');
    await expect(title).toHaveText(landing[lang].title);
    await expect(page.locator('figure img')).toHaveJSProperty('complete', true);
    await page.unroute('**/*.js');
    await page.reload();
    await expect(title).toHaveText(landing[lang].title);
    await page.screenshot({path:info.outputPath('home-' + lang + '.png')});
    await page.locator('header button:visible').click();
    await expect(page.locator('#more-links')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
