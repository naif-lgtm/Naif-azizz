import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const url = process.env.GAME_URL || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const context = await browser.newContext({
  viewport: { width: 820, height: 1180 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ar-SA',
});

const page = await context.newPage();
page.setDefaultTimeout(15000);
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForSelector('.mode-card');
const title = await page.locator('h1').first().innerText();
const credit = await page.locator('.credit').innerText();
if (title.trim() !== 'لعبة ٢') throw new Error(`title is ${title}`);
if (credit.trim() !== 'صُنعت بواسطة عبدالعزيز نايف الزامل') throw new Error(`credit is ${credit}`);
if (await page.locator('[data-level]').count() !== 15) throw new Error('level selector incomplete');
await page.screenshot({ path: path.join(outDir, 'home.png'), fullPage: false });

await page.locator('[data-level="5"]').click();
await page.getByRole('button', { name: /واحد ضد الكمبيوتر/ }).click();
await page.waitForSelector('#screen-game.active');
await page.waitForFunction(() => {
  const g = window.__abdulaziz && window.__abdulaziz.getState && window.__abdulaziz.getState();
  return g && g.status === 'playing' && g.level === 5 && g.balls && g.balls.length && g.monsters && g.monsters.length;
});
await page.waitForFunction(() => {
  const g = window.__abdulaziz.getState();
  const ball = g && g.balls && g.balls[0];
  return ball && ball.y > 220 && ball.y < 460;
}, { timeout: 12000 });
await page.waitForTimeout(180);
await page.screenshot({ path: path.join(outDir, 'gameplay.png'), fullPage: false });

const homeText = await page.locator('body').innerText();
if (!homeText.includes('صُنعت بواسطة عبدالعزيز نايف الزامل')) {
  throw new Error('credit line missing during screenshot run');
}

await browser.close();
console.log('saved screenshots/home.png and screenshots/gameplay.png');
