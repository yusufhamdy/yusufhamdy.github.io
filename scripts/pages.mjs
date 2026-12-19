import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:4321';
const sub = process.env.SUB || '';
const tag = process.env.TAG || 'page';
const sizes = { 1440: 900, 390: 844 };
const report = { overflow: [], contrast: [], failures: [], renderer: '' };
mkdirSync('shots', { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-webgl'],
});

const luminance = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

async function textBoxes(page) {
  return page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent.trim();
      const el = n.parentElement;
      if (!text || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || el.closest('.cursor-dot,.cursor-halo')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const m = cs.color.match(/[\d.]+/g).map(Number).map((v) => (cs.color.startsWith('color(') ? v * 255 : v));
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 2 || r.height < 2) continue;
        out.push({ text: text.slice(0, 28), color: m.slice(0, 3), x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height });
      }
    }
    return out;
  });
}

for (const [w, h] of Object.entries(sizes)) {
  for (const lang of ['ar', 'en']) {
    const ctx = await browser.newContext({ viewport: { width: +w, height: h }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${base}/${lang}${sub}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('.thermal')?.dataset.ready, null, { timeout: 15000 }).catch(() => console.log('not ready', lang, w));
    await page.waitForTimeout(600);
    if (!report.renderer) {
      report.renderer = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'no-webgl';
      });
    }
    // lazy images need a scroll pass
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += h / 2) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(80); }
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `shots/${tag}-${lang}-${w}.png`, fullPage: true });

    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    report.overflow.push({ lang, w: +w, scrollWidth: sw[0], viewport: sw[1], ok: sw[0] <= sw[1] });

    await page.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important;-webkit-text-fill-color:transparent!important} img{visibility:hidden!important} .grain{display:none!important} .cursor-halo,.cursor-dot{display:none!important}' });
    // text colours must be read before hiding, so reload colours from a clean page
    const clean = await ctx.newPage();
    await clean.goto(`${base}/${lang}${sub}`, { waitUntil: 'networkidle' });
    const boxes = await textBoxes(clean);
    await clean.close();

    let worst = { ratio: 99 };
    for (let y = 0; y < total; y += h * 0.8) {
      await page.evaluate((v) => scrollTo(0, v), y);
      await page.waitForTimeout(250);
      const sy = await page.evaluate(() => scrollY);
      const shot = (await page.screenshot()).toString('base64');
      const visible = boxes.filter((b) => b.y + b.h > sy && b.y < sy + h && b.y >= y && b.y < y + h * 0.8);
      const res = await page.evaluate(async ({ b64, vis, sy }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return vis.map((b) => {
          const x0 = Math.max(0, Math.floor(b.x)), y0 = Math.max(0, Math.floor(b.y - sy));
          const x1 = Math.min(c.width, Math.ceil(b.x + b.w)), y1 = Math.min(c.height, Math.ceil(b.y - sy + b.h));
          if (x1 <= x0 || y1 <= y0) return null;
          const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
          const ls = [];
          const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
          for (let i = 0; i < d.length; i += 4) ls.push(0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]));
          ls.sort((a, b) => a - b);
          return { text: b.text, color: b.color, p99: ls[Math.floor(ls.length * 0.99)] };
        }).filter(Boolean);
      }, { b64: shot, vis: visible, sy });
      for (const r of res) {
        const lt = luminance(r.color);
        const ratio = (Math.max(lt, r.p99) + 0.05) / (Math.min(lt, r.p99) + 0.05);
        if (ratio < worst.ratio) worst = { ratio: +ratio.toFixed(2), text: r.text };
        if (ratio < 4.5) report.failures.push({ lang, w: +w, text: r.text, ratio: +ratio.toFixed(2) });
      }
    }
    report.contrast.push({ lang, w: +w, worst });
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`shots/report-${tag}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ r: report.renderer.slice(0, 60), overflow: report.overflow, contrast: report.contrast, failures: report.failures.slice(0, 12), nfail: report.failures.length }));
