/** Realistic public-site walkthrough, no authentication or data mutations.
 * From project root: node record-website-realistic.mjs
 * Requires: npm install --no-save playwright; npx playwright install chromium
 */
import { chromium } from 'playwright';
import { mkdir, rename } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.WALKTHROUGH_URL || 'http://127.0.0.1:3000';
const DIR = path.resolve('walkthrough-output');
const ROUTES = [
  ['Home', '/'], ['About Us', '/about'], ['How It Works', '/how-it-works'],
  ['Membership', '/membership'], ['FAQs', '/faq'], ['Contact', '/contact'],
  ['Home', '/'],
];
const wait = ms => new Promise(r => setTimeout(r, ms));
await mkdir(DIR, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: DIR, size: { width: 1440, height: 900 } },
});
// A visible pointer is needed: Playwright's native mouse is not drawn in video.
await context.addInitScript(() => {
  const setup = () => {
    if (document.getElementById('walkthrough-pointer')) return;
    const dot = document.createElement('div');
    dot.id = 'walkthrough-pointer';
    dot.style.cssText = 'position:fixed;left:0;top:0;width:17px;height:17px;border:3px solid #fff;border-radius:50%;background:#d5a337;box-shadow:0 0 0 2px #182b49,0 3px 10px #0007;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:transform 70ms linear;';
    document.documentElement.appendChild(dot);
    document.addEventListener('mousemove', e => {
      dot.style.transform = `translate(${e.clientX - 8}px,${e.clientY - 8}px)`;
    }, true);
    document.addEventListener('pointerdown', () => {
      dot.style.background = '#fff'; dot.style.boxShadow = '0 0 0 9px #d5a33799';
      setTimeout(() => { dot.style.background = '#d5a337'; dot.style.boxShadow = '0 0 0 2px #182b49,0 3px 10px #0007'; }, 420);
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
});
const page = await context.newPage();
let failed = false;
async function scrollPage() {
  await wait(1100);
  for (let i = 0; i < 150; i++) {
    const done = await page.evaluate(() => {
      const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      if (window.scrollY >= max - 2) return true;
      window.scrollBy(0, 105);
      return false;
    });
    if (done) break;
    await wait(165);
  }
  await wait(750);
}
async function goViaMenu(route) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(650);
  // Prefer visible navigation links, not footer links or hidden mobile-menu links.
  const matches = page.locator('header a:visible, nav a:visible');
  const count = await matches.count();
  for (let i = 0; i < count; i++) {
    const link = matches.nth(i);
    const href = await link.getAttribute('href');
    if (href !== route) continue;
    const box = await link.boundingBox();
    if (!box) continue;
    await page.mouse.move(700, 440);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 35 });
    await wait(600);
    await link.click({ timeout: 2500 });
    await page.waitForURL(u => u.pathname === route, { timeout: 10000 });
    return true;
  }
  console.warn(`Visible menu link not found for ${route}; navigating directly.`);
  await page.goto(new URL(route, BASE).toString(), { waitUntil: 'domcontentloaded' });
  return false;
}
try {
  const first = await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (!first?.ok()) throw new Error(`Homepage returned HTTP ${first?.status()}`);
  for (let i = 0; i < ROUTES.length; i++) {
    const [label, route] = ROUTES[i];
    console.log(`Showing: ${label}`);
    if (i > 0) await goViaMenu(route);
    await page.locator('body').waitFor({ state: 'visible' });
    await wait(800);
    if (route === '/faq') {
      // Native details accordions: click visible summaries, with safe fallback.
      const summaries = page.locator('details summary');
      for (let j = 0; j < Math.min(2, await summaries.count()); j++) {
        try {
          const item = summaries.nth(j);
          await item.scrollIntoViewIfNeeded({ timeout: 1500 });
          const box = await item.boundingBox();
          if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 });
          await item.click({ timeout: 1500 });
          await wait(450);
        } catch { console.warn('Skipped a non-clickable FAQ item.'); }
      }
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await scrollPage();
  }
} catch (err) {
  failed = true;
  console.error('Walkthrough stopped:', err.message);
} finally {
  const video = page.video();
  await context.close();
  if (video) {
    const original = await video.path();
    const dest = path.join(DIR, 'website-walkthrough-realistic.webm');
    await rename(original, dest);
    console.log(`Video saved: ${dest}`);
  }
  await browser.close();
}
if (failed) process.exitCode = 1;
