import { test, expect } from '@playwright/test';
import { COLORS } from '../src/lib/alertColors';
import { readFileSync } from 'node:fs';

test('guide copy is localized and swatches come from the map palette', () => {
  const src = readFileSync('src/pages/Guide.tsx', 'utf8');
  expect(src).not.toMatch(/[\u0600-\u06ff]|>\s*[A-Za-z][^<>{}]*<\/|#[0-9a-f]{6}/i);
  for (const name of ['pages/Guide', 'components/AlertMap']) {
    expect(readFileSync('src/' + name + '.tsx','utf8')).toContain('../lib/alertColors');
  }
});
for (const lang of ['ar', 'en']) test('guide cards and activity ' + lang, async ({ page }, info) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/' + lang + '/guide');
  const copy = JSON.parse(readFileSync('src/i18n/locales/' + lang + '.json','utf8')).simple;
  await expect(page.locator('main ol li span').first()).toHaveText(lang === 'ar' ? '١' : '1');
  await expect(page.locator('[data-status]')).toHaveCount(5);
  expect(await page.locator('[data-status]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-status'))))
    .toEqual(['healthy','water_attention','vigor_attention','bare','unclear']);
  for (const [key, hex] of Object.entries(COLORS)) {
    const swatch = page.locator('[data-status="' + key + '"]');
    const rgb = hex.slice(1).match(/../g)!.map(v => parseInt(v,16));
    await expect(swatch).toHaveCSS('background-color','rgb(' + rgb.join(', ') + ')');
    await expect(page.getByText(copy.actions[key], {exact:false})).toBeVisible();
  }
  await page.getByText(copy.terms.activity.title).click();
  await expect(page.getByText(copy.terms.activity.body)).toBeVisible();
  await page.getByText(copy.terms.cite.title).click();
  await expect(page.getByRole('link',{name:copy.download})).toBeVisible();
  await page.screenshot({path:info.outputPath('guide-'+lang+'.png'),fullPage:true});
});
