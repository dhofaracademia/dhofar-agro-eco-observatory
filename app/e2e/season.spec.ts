import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

for (const lang of ['ar','en']) test('season evidence and optional controls ' + lang, async ({page}, info) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/' + lang + '/analysis');
  await expect(page.getByTestId('season-note')).toBeVisible();
  const id = JSON.parse(readFileSync('public/data/aou/aou_registry.geojson','utf8')).features[0].properties.aou_id;
  await page.getByLabel(lang === 'ar' ? 'أو اختر منطقة رصد متاحة' : 'Or choose an available monitoring area').selectOption(id);
  const panel = page.getByTestId('season-evidence').first();
  await expect(panel).toBeVisible();
  await panel.locator('summary').click();
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath('season-'+lang+'.png')});
  await page.goto('/' + lang + '/map');
  await page.getByText(lang === 'ar' ? 'خرائط العينات الزراعية ومواقع استعادة الغطاء النباتي' : 'Agricultural samples and restoration site maps').click();
  const toggle = page.getByRole('checkbox',{name:lang === 'ar' ? /المراجع الصحراوية/ : /Show desert controls/});
  await expect(toggle).not.toBeChecked();
  await expect(page.locator('.desert-control')).toHaveCount(0);
  const pivots=page.getByTestId('pivots');
  await expect(pivots).not.toBeChecked();
  await pivots.check();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(376);
  const candidates=JSON.parse(readFileSync('public/data/events/pivot_candidates.geojson','utf8'));
  await expect(page.locator('.pivot-candidate')).toHaveCount(candidates.features.length);
  await page.locator('.pivot-candidate').first().evaluate(e=>e.closest('.leaflet-container')?.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('pivots-'+lang+'.png')});
  await pivots.uncheck();
  await toggle.check();
  const controls = JSON.parse(readFileSync('public/data/controls/control_observations.json','utf8'));
  await expect(page.locator('.desert-control')).toHaveCount(controls.features.filter((f:any) => f.properties.active).length);
});

test('all components keep bilingual copy in locale files', async () => {
  const {readdirSync} = await import('node:fs');
  for (const dir of ['src/components','src/pages']) for (const file of readdirSync(dir).filter(f => f.endsWith('.tsx'))) {
    const source = readFileSync(dir+'/' + file,'utf8');
    expect(source.match(/[\u0621-\u064a]|>\s*[A-Za-z]+ [A-Za-z]+[^{}<>]*<\//g),file).toBeNull();
  }
});

test('one new signal never becomes a majority claim', async ({page}) => {
  const {release_id}=JSON.parse(readFileSync('public/data/latest_release.json','utf8'));
  await page.route('**/season_summary.json',r=>r.fulfill({json:{release_id,as_of:'2026-12-08',strong_current:['one'],new_units:['one'],majority_new:true}}));
  await page.goto('/en/analysis');
  await expect(page.getByTestId('season-note')).toContainText('only strong signal');
  await expect(page.getByTestId('season-note')).not.toContainText('Most strong');
});
