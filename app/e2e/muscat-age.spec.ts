import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const manifest = read('public/data/latest_release.json');
const meta = read('public/data/' + manifest.path + '/meta/run_meta.json');
const midnight = Date.parse(meta.observation_date + 'T00:00:00+04:00');

for (const lang of ['ar','en']) {
  test('observation age follows the Muscat calendar ' + lang, async ({page}, info) => {
    await page.setViewportSize({width:375,height:812});
    const copy = read('src/i18n/locales/' + lang + '.json').simple;
    const prefix = copy.age.split('{{when}}')[0];
    await page.clock.install({time:new Date(midnight)});
    await page.clock.pauseAt(new Date(midnight + 86400000 - 1000));
    await page.goto('/' + lang);
    const panel = page.getByRole('region', {name:copy.readingStatus, exact:true});
    await page.locator('main > div > details > summary').click();
    await expect(panel.getByRole('button',{name:copy.checkPublished})).toBeEnabled();
    await expect(panel).not.toContainText(prefix);
    await page.clock.fastForward(1000);
    await expect(panel).toContainText(lang === 'ar' ? 'قبل يوم واحد' : '1 day ago');
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath('age-' + lang + '.png')});
  });
}
