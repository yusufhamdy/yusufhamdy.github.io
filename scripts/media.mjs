import { chromium } from 'playwright';

const targets = [
  { name: 'ghareeb', url: 'https://ghareebalquran.com', wait: 2500 },
  { name: 'freshcart', url: 'https://freshcart-fcis3.vercel.app/', wait: 4000 },
  { name: 'adasa', url: 'https://yusufhamdy.github.io/adasa-blog/', wait: 2500 },
  { name: 'mudabbir', url: 'https://yusufhamdy.github.io/mudabbir/', wait: 2500 },
  { name: 'contacthub', url: 'http://localhost:5198/', wait: 1000, seed: true },
];
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

const demo = [
  ['Mona Adel', '01000000001', 'mona@example.com', 'Friends', true],
  ['Omar Hassan', '01000000002', 'omar@example.com', 'Work', false],
  ['Salma Nabil', '01000000003', 'salma@example.com', 'Family', true],
  ['Karim Fathy', '01000000004', 'karim@example.com', 'School', false],
  ['Nour Samir', '01000000005', 'nour@example.com', 'Friends', false],
  ['Hana Tarek', '01000000006', 'hana@example.com', 'Work', false],
].map(([name, phone, email, group, favorite], i) => ({
  id: String(i + 1), name, phone, email, address: 'Cairo', group, notes: '', favorite, emergency: false,
}));

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
for (const [label, viewport] of Object.entries(sizes)) {
  for (const t of targets.filter((x) => !process.env.ONLY || x.name === process.env.ONLY)) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'en-US' });
    if (t.seed) await ctx.addInitScript((d) => localStorage.setItem('contactHub.contacts', JSON.stringify(d)), demo);
    const page = await ctx.newPage();
    try {
      await page.goto(t.url, { waitUntil: 'networkidle', timeout: 45000 });
    } catch { /* keep going with what loaded */ }
    await page.waitForTimeout(t.wait);
    await page.screenshot({ path: `public/media/${t.name}-${label}.jpg`, type: 'jpeg', quality: 82 });
    console.log(t.name, label);
    await ctx.close();
  }
}
await browser.close();
