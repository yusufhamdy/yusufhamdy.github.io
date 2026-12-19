import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const site = JSON.parse(readFileSync('data/site.json', 'utf8'));
const { hero, ghareeb_page: gp } = site.sections;
const pub = (p) => pathToFileURL(resolve('public', p)).href;
const out = 'public/media/og';
mkdirSync(out, { recursive: true });

const pages = [
  ['home', { ar: [hero.title_ar], en: [hero.title_en] }],
  ['ghareeb', { ar: [gp.title_ar, gp.sub_ar], en: [gp.title_en, gp.sub_en] }],
];

const html = (lang, [headline, sub]) => `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
@font-face{font-family:Plex;font-weight:700;src:url(${pub('fonts/ibm-plex-sans-latin-700-normal.woff2')})}
@font-face{font-family:Plex;font-weight:400;src:url(${pub('fonts/ibm-plex-sans-latin-400-normal.woff2')})}
@font-face{font-family:PlexAr;font-weight:700;src:url(${pub('fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2')})}
@font-face{font-family:PlexAr;font-weight:400;src:url(${pub('fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2')})}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#070707 url(${pub('bg-fallback-desktop.jpg')}) center/cover;color:#ECE6E4;
font-family:Plex,PlexAr,sans-serif;position:relative;overflow:hidden}
.scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,7,.1),rgba(7,7,7,.7))}
.wrap{position:absolute;inset:0;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
.name{font-size:30px;font-weight:700;letter-spacing:.01em}
h1{font-size:${headline.length > 30 ? 68 : 96}px;line-height:1.35;font-weight:700;max-inline-size:1000px}
.sub{margin-block-start:20px;font-size:38px;line-height:1.5;color:#d6cfd0}
</style></head><body><div class="scrim"></div><div class="wrap">
<div class="name">${site.owner['name_' + lang]}</div>
<div><h1>${headline}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, langs] of pages) {
  for (const lang of ['ar', 'en']) {
    const file = resolve(out, `${name}-${lang}.html`);
    writeFileSync(file, html(lang, langs[lang]));
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${out}/${name}-${lang}.jpg`, type: 'jpeg', quality: 88 });
    (await import('node:fs')).unlinkSync(file);
  }
}
await browser.close();
