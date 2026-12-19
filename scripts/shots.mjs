import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const base = 'http://localhost:4321';
const widths = [1440, 390];
const langs = ['ar', 'en'];
const report = { renderer: '', contrast: [], black: {}, reduced: {} };
mkdirSync('shots', { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-webgl'],
});

const newPage = async (width, opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, ...opts });
  return { ctx, page: await ctx.newPage() };
};
const open = async (page, lang, wait = 1500) => {
  await page.goto(`${base}/${lang}`);
  await page.waitForSelector('.thermal[data-ready]');
  await page.waitForTimeout(wait);
};

// static fallbacks + black ratio, from the shader's own frame
for (const width of widths) {
  const { ctx, page } = await newPage(width, { reducedMotion: 'reduce' });
  await open(page, 'ar', 400);
  if (!report.renderer) {
    report.renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'no-webgl';
    });
  }
  await page.addStyleTag({ content: '.grain,main,header,.cursor-dot,.cursor-halo{display:none!important}' });
  const name = width > 600 ? 'desktop' : 'mobile';
  const buf = await page.screenshot({ type: 'jpeg', quality: 82 });
  writeFileSync(`public/bg-fallback-${name}.jpg`, buf);
  const png = (await page.screenshot()).toString('base64');
  report.black[name] = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) < 40) dark++;
    return +(dark / (d.length / 4)).toFixed(3);
  }, png);
  await ctx.close();
}

const bloomPoint = (lang, width) => {
  const mobile = width < 600;
  const fx = mobile ? 0.7 : 0.3;
  return { fx: lang === 'ar' ? fx : 1 - fx, fy: mobile ? 0.72 : 0.62 };
};

for (const width of widths) {
  for (const lang of langs) {
    const { ctx, page } = await newPage(width, { hasTouch: width < 600 });
    await open(page, lang);
    const name = `shots/home-${lang}-${width}`;
    const vw = page.viewportSize();
    await page.screenshot({ path: `${name}-rest.png` });
    const { fx, fy } = bloomPoint(lang, width);
    await page.mouse.move(vw.width * 0.5, vw.height * 0.2);
    await page.mouse.move(vw.width * fx, vw.height * fy, { steps: 14 });
    await page.mouse.move(vw.width * fx + 4, vw.height * fy + 3, { steps: 3 });
    await page.screenshot({ path: `${name}-bloom.png` });
    await page.mouse.move(2, 2);
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${name}-scroll50.png` });
    await ctx.close();
  }
}

// 6 s recording: desktop /ar, slow scroll + pointer
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: 'shots/_video', size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();
  await open(page, 'ar', 800);
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 6200) {
    const k = (Date.now() - t0) / 6200;
    await page.mouse.move(720 + Math.cos(k * 7) * 420, 450 + Math.sin(k * 7) * 260);
    if (i++ % 2 === 0) await page.mouse.wheel(0, 22);
    await page.waitForTimeout(33);
  }
  await ctx.close();
}

// contrast: real pixels behind each text line, text hidden
const sels = '.site-name,.site-header nav a,.eyebrow,.hero h1,.lead,.stats dt,.stats dd';
for (const width of widths) {
  for (const lang of langs) {
    const { ctx, page } = await newPage(width, { hasTouch: width < 600 });
    await open(page, lang, 800);
    const vw = page.viewportSize();
    for (const state of ['rest', 'bloom']) {
      if (state === 'bloom') {
        const { fx, fy } = bloomPoint(lang, width);
        await page.mouse.move(vw.width * (1 - fx), vw.height * 0.3);
        await page.mouse.move(vw.width * fx, vw.height * fy, { steps: 10 });
        await page.mouse.move(vw.width * (1 - fx), vw.height * 0.45, { steps: 10 });
      }
      const rects = await page.evaluate((sels) => {
        const out = [];
        document.querySelectorAll(sels).forEach((el) => {
          const color = getComputedStyle(el).color;
          const range = document.createRange();
          range.selectNodeContents(el);
          for (const r of range.getClientRects()) {
            if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue;
            out.push({ sel: el.className || el.tagName, x: r.x, y: r.y, w: r.width, h: r.height, color });
          }
        });
        return out;
      }, sels);
      await page.addStyleTag({ content: '*{color:transparent!important}.cursor-dot,.cursor-halo{display:none!important}' });
      const shot = (await page.screenshot()).toString('base64');
      const res = await page.evaluate(async ({ shot, rects }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${shot}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lum = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
        return rects.map((r) => {
          const d = g.getImageData(Math.round(r.x), Math.round(r.y), Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h))).data;
          const ls = [];
          for (let i = 0; i < d.length; i += 4) ls.push(lum(d[i], d[i + 1], d[i + 2]));
          ls.sort((a, b) => a - b);
          const [tr, tg, tb] = r.color.match(/\d+/g).map(Number);
          const tl = lum(tr, tg, tb);
          const ratio = (bg) => +((Math.max(tl, bg) + 0.05) / (Math.min(tl, bg) + 0.05)).toFixed(2);
          return { sel: r.sel, p99: ratio(ls[Math.floor(ls.length * 0.99)]), max: ratio(ls[ls.length - 1]) };
        });
      }, { shot, rects });
      report.contrast.push(...res.map((r) => ({ lang, width, state, ...r })));
      await page.reload();
      await page.waitForSelector('.thermal[data-ready]');
      await page.waitForTimeout(500);
    }
    await ctx.close();
  }
}

// reduced motion: grain static, one frame
{
  const { ctx, page } = await newPage(1440, { reducedMotion: 'reduce' });
  await open(page, 'en', 400);
  report.reduced = await page.evaluate(() => ({
    grainAnimation: getComputedStyle(document.querySelector('.grain')).animationName,
  }));
  await ctx.close();
}

await browser.close();
writeFileSync('shots/report.json', JSON.stringify(report, null, 1));
const bad = report.contrast.filter((c) => c.p99 < 4.5);
console.log('renderer:', report.renderer);
console.log('black:', report.black, 'reduced:', report.reduced);
console.log('min p99:', Math.min(...report.contrast.map((c) => c.p99)), 'min max:', Math.min(...report.contrast.map((c) => c.max)));
console.log('fails:', bad.map((c) => `${c.lang}/${c.width}/${c.state}/${c.sel}=${c.p99}`));
