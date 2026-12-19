import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const base = 'http://localhost:4321';
const widths = [1440, 390];
const langs = ['ar', 'en'];
const report = { renderer: '', contrast: [], focus: [], reduced: {} };

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-webgl'],
});

async function rendererOf(page) {
  return page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'no-webgl';
  });
}

async function newPage(width, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, ...opts });
  return { ctx, page: await ctx.newPage() };
}

// static fallback PNG: the shader's own frame, rendered large
{
  const { ctx, page } = await newPage(2880, { reducedMotion: 'reduce' });
  await page.goto(`${base}/en/lab/thermal`);
  await page.waitForSelector('.blob-stage[data-ready]');
  report.renderer = await rendererOf(page);
  const url = await page.evaluate(() => document.querySelector('.blob-canvas').toDataURL('image/png'));
  writeFileSync('public/thermal-blob.png', Buffer.from(url.split(',')[1], 'base64'));
  await ctx.close();
}

const blobCenter = (page) => page.evaluate(() => {
  const r = document.querySelector('.blob-stage').getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, radius: r.width / 3.2 };
});

for (const width of widths) {
  for (const lang of langs) {
    const { ctx, page } = await newPage(width, { hasTouch: width < 600 });
    await page.goto(`${base}/${lang}/lab/thermal`);
    await page.waitForTimeout(1200);
    const name = `shots/thermal-${lang}-${width}`;
    await page.screenshot({ path: `${name}-rest.png` });
    const c = await blobCenter(page);
    await page.mouse.move(c.x - c.radius * 3.4, c.y - c.radius * 2.4);
    await page.mouse.move(c.x - c.radius * 1.5, c.y - c.radius * 1.1, { steps: 12 });
    await page.waitForTimeout(1400);
    await page.screenshot({ path: `${name}-pointer.png` });
    await page.mouse.move(5, 5);
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${name}-scroll50.png` });
    await ctx.close();
  }
}

// 6 s recording, desktop /en
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: 'shots/video', size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();
  await page.goto(`${base}/en/lab/thermal`);
  await page.waitForTimeout(1000);
  const c = await blobCenter(page);
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    const k = (Date.now() - t0) / 6000;
    const ang = -2.6 + k * 7.2;
    const reach = c.radius * (3.4 - 2.2 * Math.sin(k * Math.PI));
    await page.mouse.move(c.x + Math.cos(ang) * reach, c.y + Math.sin(ang) * reach);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(300);
  await ctx.close();
}

// contrast: sample the real pixels behind text with text hidden
for (const lang of langs) {
  const { ctx, page } = await newPage(1440);
  await page.goto(`${base}/${lang}/lab/thermal`);
  await page.waitForTimeout(800);
  for (const pos of [0, 0.35, 0.7]) {
    await page.evaluate((f) => window.scrollTo(0, f * (document.documentElement.scrollHeight - innerHeight)), pos);
    await page.waitForTimeout(500);
    const rects = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('h1,h2,.lead,.eyebrow,.words,.card-title').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        const cs = getComputedStyle(el);
        const m = 8; out.push({ sel: el.className || el.tagName, x: r.x + m, y: Math.max(0, r.y) + m, w: Math.max(1, r.width - 2 * m), h: Math.max(1, Math.min(r.bottom, innerHeight) - Math.max(0, r.y) - 2 * m), color: cs.color });
      });
      return out;
    });
    await page.addStyleTag({ content: '*{color:transparent!important}.cursor-dot,.cursor-halo{display:none!important}' });
    const shot = (await page.screenshot()).toString('base64');
    await page.reload();
    await page.waitForTimeout(300);
    const res = await page.evaluate(async ({ shot, rects }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${shot}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const lum = (r, gg, b) => [r, gg, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      return rects.map((r) => {
        const d = g.getImageData(Math.round(r.x), Math.round(r.y), Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h))).data;
        let max = 0;
        for (let i = 0; i < d.length; i += 4) max = Math.max(max, lum(d[i], d[i + 1], d[i + 2]));
        const [tr, tg, tb] = r.color.match(/\d+/g).map(Number);
        const tl = lum(tr, tg, tb);
        return { sel: r.sel, ratio: +((Math.max(tl, max) + 0.05) / (Math.min(tl, max) + 0.05)).toFixed(2) };
      });
    }, { shot, rects });
    report.contrast.push(...res.map((r) => ({ lang, scroll: pos, ...r })));
  }
  await ctx.close();
}

// keyboard focus + reduced motion
{
  const { ctx, page } = await newPage(1440);
  await page.goto(`${base}/en/lab/thermal`);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    report.focus.push(await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return `${e.className || e.tagName}: outline ${s.outlineStyle} ${s.outlineWidth}`; }));
  }
  await ctx.close();
}
{
  const { ctx, page } = await newPage(1440, { reducedMotion: 'reduce' });
  await page.goto(`${base}/en/lab/thermal`);
  await page.waitForTimeout(700);
  const a = await page.evaluate(() => document.querySelector('.blob-canvas').toDataURL().length + ':' + document.querySelector('.blob-canvas').toDataURL().slice(-60));
  await page.waitForTimeout(1200);
  const b = await page.evaluate(() => document.querySelector('.blob-canvas').toDataURL().length + ':' + document.querySelector('.blob-canvas').toDataURL().slice(-60));
  report.reduced = await page.evaluate(() => ({
    grainAnimation: getComputedStyle(document.querySelector('.grain')).animationName,
    cardOpacity: getComputedStyle(document.querySelector('.card')).opacity,
    wordsWhite: getComputedStyle(document.querySelector('.ws-word')).color,
  }));
  report.reduced.canvasStatic = a === b;
  await ctx.close();
}

await browser.close();
writeFileSync('shots/report.json', JSON.stringify(report, null, 1));
const worst = Math.min(...report.contrast.map((c) => c.ratio));
console.log('renderer:', report.renderer);
console.log('min contrast:', worst, report.contrast.filter((c) => c.ratio < 4.5).map((c) => `${c.lang}/${c.scroll}/${c.sel}=${c.ratio}`));
console.log('focus:', report.focus);
console.log('reduced:', report.reduced);
