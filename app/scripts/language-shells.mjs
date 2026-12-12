import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const shell = await readFile('dist/index.html', 'utf8');
for (const lang of ['ar', 'en']) {
  const ar = lang === 'ar';
  const { appName, subtitle } = JSON.parse(await readFile(`src/i18n/locales/${lang}.json`, 'utf8'));
  const escape = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const title = escape(appName);
  const description = escape(subtitle);
  const tag = `<html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}">`;
  const html = shell.replace(/<html[^>]*>/, tag)
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/, `<meta name="description" content="${description}" />`)
    .replace(/<meta\s+property="og:title"[^>]*>/, `<meta property="og:title" content="${title}" />`)
    .replace(/<meta\s+property="og:description"[^>]*>/, `<meta property="og:description" content="${description}" />`);
  for (const token of [tag, `<title>${title}</title>`, `og:title" content="${title}"`,
      `og:description" content="${description}"`, `name="description" content="${description}"`]) {
    assert.ok(html.includes(token), 'Missing localized shell metadata: ' + token);
  }
  await mkdir('dist/' + lang, {recursive:true});
  await writeFile(`dist/${lang}/index.html`, html);
}
