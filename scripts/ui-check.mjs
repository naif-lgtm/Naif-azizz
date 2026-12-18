import { chromium } from 'playwright';

const url = process.env.GAME_URL || 'http://127.0.0.1:3000/';
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const context = await browser.newContext({
  viewport: { width: 820, height: 1180 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ar-SA',
});

const page = await context.newPage();
page.setDefaultTimeout(12000);
await page.goto(url, { waitUntil: 'networkidle' });

const credit = await page.locator('.credit').innerText();
assert(credit.trim() === 'صُنعت بواسطة عبدالعزيز نايف الزامل', 'credit mismatch');
assert((await page.locator('h1').first().innerText()).trim() === 'لعبة ٢', 'title mismatch');
assert(await page.locator('[data-level]').count() === 15, 'levels missing');
assert(await page.locator('html').getAttribute('dir') === 'rtl', 'dir rtl missing');
assert(await page.locator('.mode-card').count() === 4, 'expected 4 modes');

await page.getByRole('button', { name: 'تعاون' }).click();
await page.getByRole('button', { name: /واحد ضد الكمبيوتر/ }).click();
await page.waitForSelector('#screen-game.active');
await page.waitForFunction(() => {
  const g = window.__abdulaziz.getState();
  return g && g.style === 'coop' && g.hearts === 3;
});
const hearts = await page.locator('#hud-score').innerText();
assert(hearts.includes('♥'), `coop hearts missing: ${hearts}`);
await page.locator('#btn-menu').click();
await page.waitForSelector('#screen-home.active');

await page.getByRole('button', { name: 'تحدّي', exact: true }).click();
await page.getByRole('button', { name: /واحد ضد واحد/ }).click();
await page.waitForSelector('#screen-online.active');
await page.locator('#btn-create').click();
await page.waitForSelector('#screen-lobby.active');
const code = (await page.locator('#lobby-code').innerText()).trim();
assert(/^\d{4}$/.test(code), `bad room code ${code}`);

const guest = await browser.newContext({
  viewport: { width: 820, height: 1180 },
  isMobile: true,
  hasTouch: true,
  locale: 'ar-SA',
});
const page2 = await guest.newPage();
await page2.goto(url, { waitUntil: 'networkidle' });
await page2.getByRole('button', { name: /واحد ضد واحد/ }).click();
await page2.locator('#room-code').fill(code);
await page2.locator('#btn-join').click();
await page2.waitForSelector('#screen-lobby.active');
await page.locator('#btn-start').click();
await page.waitForSelector('#screen-game.active');
await page2.waitForSelector('#screen-game.active');
await page.waitForFunction(() => window.__abdulaziz.getState()?.paddles?.length === 2);

const canvas = page.locator('#game-canvas');
const box = await canvas.boundingBox();
await page.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.8);
await page.waitForTimeout(250);
const hostState = await page.evaluate(() => window.__abdulaziz.getState());
const guestState = await page2.evaluate(() => window.__abdulaziz.getState());
assert(hostState && guestState, 'missing synced state');
assert(Math.abs(hostState.paddles[0].x - guestState.paddles[0].x) < 8, 'paddles diverged across iPads');

await browser.close();
console.log('ui-check ok', { code, hostX: hostState.paddles[0].x, guestX: guestState.paddles[0].x });
