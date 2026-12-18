import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

function chromeLaunch() {
  const executablePath = process.env.CHROME_PATH
    || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  return {
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const url = process.env.GAME_URL || 'http://127.0.0.1:3000/';

const browser = await chromium.launch(chromeLaunch());

const context = await browser.newContext({
  viewport: { width: 820, height: 1180 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ar-SA',
});
await context.addInitScript(() => localStorage.setItem('aziz-lang', 'ar'));

const page = await context.newPage();
page.setDefaultTimeout(15000);
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForSelector('.mode-card');
const title = (await page.locator('h1').first().innerText()).trim();
const credit = (await page.locator('.credit').innerText()).trim();
if (title !== 'لعبة ٢') throw new Error(`title is ${title}`);
if (credit !== 'صُنعت بواسطة عبدالعزيز نايف الزامل') throw new Error(`credit is ${credit}`);
if (await page.locator('[data-level]').count() !== 15) throw new Error('level selector incomplete');
await page.screenshot({ path: path.join(outDir, 'home-ar.png'), fullPage: false });
await page.screenshot({ path: path.join(outDir, 'home.png'), fullPage: false });

await page.locator('#btn-lang-home').click();
await page.waitForFunction(() => document.documentElement.dir === 'ltr');
const enTitle = (await page.locator('h1').first().innerText()).trim();
const enCredit = (await page.locator('.credit').innerText()).trim();
if (enTitle !== 'Game 2') throw new Error(`english title is ${enTitle}`);
if (enCredit !== 'Created by Abdulaziz Naif Alzamil') throw new Error(`english credit is ${enCredit}`);
await page.screenshot({ path: path.join(outDir, 'home-en.png'), fullPage: false });

async function playSkin(skin, file) {
  if (skin) await page.locator(`[data-skin="${skin}"]`).click();
  await page.locator('[data-level="5"]').click();
  await page.getByRole('button', { name: /1 vs Computer/ }).click();
  await page.waitForSelector('#screen-game.active');
  await page.waitForFunction(() => {
    const g = window.__abdulaziz && window.__abdulaziz.getState && window.__abdulaziz.getState();
    return g && g.status === 'playing' && g.level === 5 && g.balls && g.balls.length && g.monsters && g.monsters.length;
  });
  await page.waitForFunction(() => {
    const ball = window.__abdulaziz.getState().balls[0];
    return ball && ball.y > 180 && ball.y < 500;
  }, { timeout: 12000 });
  await page.waitForTimeout(520);
  await page.screenshot({ path: path.join(outDir, file), fullPage: false });
  await page.locator('#btn-menu').click();
  await page.waitForSelector('#screen-home.active');
}

await playSkin(null, 'gameplay-en.png');
fs.copyFileSync(path.join(outDir, 'gameplay-en.png'), path.join(outDir, 'gameplay.png'));
await playSkin('football', 'gameplay-tall.png');
await playSkin('star', 'gameplay-wide.png');

const body = await page.locator('body').innerText();
if (!body.includes('Created by Abdulaziz Naif Alzamil')) throw new Error('english credit missing at the end');

await browser.close();
console.log('saved home-ar, home-en, gameplay-en, gameplay-tall, gameplay-wide');
