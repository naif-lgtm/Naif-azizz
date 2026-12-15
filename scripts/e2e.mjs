import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices, webkit } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 4173;
const BASE = `http://127.0.0.1:${PORT}`;
const CREDIT = 'صُنعت بواسطة عبدالعزيز نايف الزامل';
const shots = '/opt/cursor/artifacts';
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;

const words = ['صفر', 'واحد', 'اثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];

function toArabicDigits(code) {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return code.replace(/\d/g, (digit) => arabic[Number(digit)]);
}

function startServer() {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => {
    log += chunk;
  });
  child.stderr.on('data', (chunk) => {
    log += chunk;
  });
  return { child, readLog: () => log };
}

async function waitHealth(readLog) {
  const start = Date.now();
  let lastError = '';
  while (Date.now() - start < 10000) {
    try {
      const response = await fetch(`${BASE}/health`);
      if (response.ok) return;
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`server did not start (${lastError})\n${readLog()}`);
}

function deviceOr(name, fallback) {
  if (devices[name]) return { ...devices[name], locale: 'ar-SA' };
  return { ...fallback, locale: 'ar-SA', hasTouch: true, isMobile: true };
}

async function waitPhase(page, phase, timeout = 10000) {
  await page.waitForFunction((expected) => document.getElementById('room')?.dataset.phase === expected, phase, { timeout });
}

async function roomData(page) {
  return page.locator('#room').evaluate((el) => ({
    phase: el.dataset.phase || '',
    my: el.dataset.myScore || '',
    opp: el.dataset.oppScore || '',
    result: el.dataset.result || '',
    showMe: el.dataset.showMe || '',
    showOpp: el.dataset.showOpp || '',
    oppChoice: el.dataset.opponentChoice || '',
    oppPicked: el.dataset.opponentPicked || '',
  }));
}

async function assertCredits(page) {
  const texts = (await page.locator('.credit-text').allTextContents()).map((text) => text.trim());
  assert.deepEqual(texts, [CREDIT, CREDIT]);
  for (const credit of await page.locator('.credit-text').all()) {
    await assertInViewport(page, credit);
  }
}

async function assertInViewport(page, locator) {
  const box = await locator.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(box, 'element has no box');
  assert.ok(box.height >= 8, `too small ${box.height}`);
  assert.ok(box.y >= -1, `above viewport ${box.y}`);
  assert.ok(box.x >= -1, `left of viewport ${box.x}`);
  assert.ok(box.y + box.height <= viewport.height + 1, `below viewport ${box.y + box.height} > ${viewport.height}`);
  assert.ok(box.x + box.width <= viewport.width + 1, `past viewport ${box.x + box.width} > ${viewport.width}`);
  return box;
}

function overlaps(a, b) {
  return !(a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1 || a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1);
}

async function assertNoOverflow(page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(extra <= 1, `horizontal overflow ${extra}`);
}

function hook(page, label, errors) {
  page.on('pageerror', (error) => {
    errors.push(`${label}: ${error.message}`);
  });
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(shots, name), fullPage: false });
}

async function playRound(pageA, pageB, choiceA, choiceB) {
  await waitPhase(pageA, 'play');
  await waitPhase(pageB, 'play');
  await pageA.locator(`[data-move="${choiceA}"]`).click();
  await pageB.waitForFunction(() => document.getElementById('room')?.dataset.opponentPicked === '1');
  const hidden = await roomData(pageB);
  assert.equal(hidden.oppChoice, 'hidden');
  assert.equal(hidden.showOpp, 'hidden');
  const oppText = await pageB.locator('[data-role="opponent"]').innerText();
  for (const secret of ['حجرة', 'ورقة', 'مقص', '🪨', '📄', '✂️']) {
    assert.equal(oppText.includes(secret), false, `opponent saw ${secret}: ${oppText}`);
  }
  await pageB.locator(`[data-move="${choiceB}"]`).click();
  await waitPhase(pageA, 'reveal');
  await waitPhase(pageB, 'reveal');
  return { a: await roomData(pageA), b: await roomData(pageB) };
}

async function main() {
  await mkdir(shots, { recursive: true });
  const server = startServer();
  const errors = [];
  let browser;
  try {
    await waitHealth(server.readLog);
    browser = await engine.launch();
    const contextA = await browser.newContext(deviceOr('iPad Mini landscape', {
      viewport: { width: 1024, height: 768 },
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    }));
    const contextB = await browser.newContext(deviceOr('iPad Mini', {
      viewport: { width: 768, height: 1024 },
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    }));
    const contextC = await browser.newContext(deviceOr('iPad Mini', {
      viewport: { width: 768, height: 1024 },
    }));
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const pageC = await contextC.newPage();
    hook(pageA, 'A', errors);
    hook(pageB, 'B', errors);
    hook(pageC, 'C', errors);
    pageA.setDefaultTimeout(10000);
    pageB.setDefaultTimeout(10000);
    pageC.setDefaultTimeout(10000);

    console.log('viewports', pageA.viewportSize(), pageB.viewportSize(), 'engine', process.env.BROWSER || 'chromium');

    await pageA.goto(BASE, { waitUntil: 'load' });
    await pageB.goto(BASE, { waitUntil: 'load' });
    await assertCredits(pageA);
    await assertCredits(pageB);
    assert.equal(await pageA.locator('#sound-btn').getAttribute('aria-pressed'), 'false');
    await pageA.locator('#sound-btn').click();
    assert.equal(await pageA.locator('#sound-btn').getAttribute('aria-pressed'), 'true');
    await pageA.locator('#sound-btn').click();
    assert.equal(await pageA.locator('#sound-btn').getAttribute('aria-pressed'), 'false');
    await shot(pageA, 'home-landscape.png');
    await shot(pageB, 'home-portrait.png');

    await pageA.getByRole('button', { name: 'ابدأ غرفة جديدة' }).click();
    await pageA.locator('#create-form').evaluate((form) => form.requestSubmit());
    await pageA.waitForSelector('#create-error:not([hidden])');
    assert.equal((await pageA.locator('#create-error').innerText()).trim(), 'اكتب اسمك');

    await pageA.locator('#create-name').fill('عبدالعزيز');
    await pageA.locator('#create-submit').click();
    await pageA.waitForSelector('[data-code]');
    const abandoned = await pageA.locator('[data-code]').getAttribute('data-code');
    assert.match(abandoned, /^\d{4}$/);
    await pageA.locator('#leave-btn').click();
    await pageA.waitForSelector('#view-home:not([hidden])');

    await pageB.getByRole('button', { name: 'ادخل غرفة' }).click();
    await pageB.locator('#join-code').fill(abandoned);
    await pageB.locator('#join-name').fill('محمد');
    await pageB.locator('#join-submit').click();
    await pageB.waitForSelector('#join-error:not([hidden])');
    assert.equal((await pageB.locator('#join-error').innerText()).trim(), 'ما لقينا الغرفة');
    await pageB.locator('#join-back').click();

    await pageA.getByRole('button', { name: 'ابدأ غرفة جديدة' }).click();
    await pageA.locator('#create-name').fill('عبدالعزيز');
    await pageA.locator('#create-submit').click();
    await pageA.waitForFunction((previous) => {
      const view = document.getElementById('view-room');
      const code = view && !view.hidden
        ? view.querySelector('[data-code]')?.getAttribute('data-code')
        : '';
      return Boolean(code) && code !== previous;
    }, abandoned);
    const code = await pageA.locator('#view-room [data-code]').getAttribute('data-code');
    assert.match(code, /^\d{4}$/);
    const digitText = (await pageA.locator('.digit').allTextContents()).map((text) => text.trim());
    const wordText = (await pageA.locator('.digit-word').allTextContents()).map((text) => text.trim());
    assert.deepEqual(digitText.join(''), code);
    wordText.forEach((word, index) => assert.equal(word, words[Number(digitText[index])]));
    assert.equal((await pageA.locator('.banner').innerText()).trim(), 'ننتظر صاحبك...');
    await assertCredits(pageA);
    await shot(pageA, 'lobby.png');

    await pageB.getByRole('button', { name: 'ادخل غرفة' }).click();
    await pageB.locator('#join-code').fill(toArabicDigits(code));
    assert.equal(await pageB.locator('#join-code').inputValue(), code);
    await pageB.locator('#join-name').fill('محمد');
    await pageB.locator('#join-submit').click();

    await waitPhase(pageA, 'play');
    await waitPhase(pageB, 'play');
    assert.equal(await pageA.locator('.banner').count(), 0);
    await assertCredits(pageA);
    await assertCredits(pageB);
    await assertNoOverflow(pageA);
    await assertNoOverflow(pageB);

    for (const button of await pageA.locator('.move').all()) {
      const box = await assertInViewport(pageA, button);
      assert.ok(box.height >= 64, `landscape move height ${box.height}`);
      assert.ok(box.width >= 64, `landscape move width ${box.width}`);
    }
    for (const button of await pageB.locator('.move').all()) {
      const box = await assertInViewport(pageB, button);
      assert.ok(box.height >= 64, `portrait move height ${box.height}`);
      assert.ok(box.width >= 64, `portrait move width ${box.width}`);
    }
    const footerA = await pageA.locator('.site-foot').boundingBox();
    const soundA = await pageA.locator('#sound-btn').boundingBox();
    for (const button of await pageA.locator('.move').all()) {
      const box = await button.boundingBox();
      assert.equal(overlaps(box, footerA), false);
      assert.equal(overlaps(box, soundA), false);
    }
    await shot(pageA, 'play-landscape.png');
    await shot(pageB, 'play-portrait.png');

    await pageC.goto(BASE, { waitUntil: 'load' });
    await pageC.getByRole('button', { name: 'ادخل غرفة' }).click();
    await pageC.locator('#join-code').fill(code);
    await pageC.locator('#join-name').fill('خالد');
    await pageC.locator('#join-submit').click();
    await pageC.waitForSelector('#join-error:not([hidden])');
    assert.equal((await pageC.locator('#join-error').innerText()).trim(), 'الغرفة مليانة');
    await shot(pageC, 'room-full.png');
    assert.equal((await roomData(pageA)).phase, 'play');
    assert.equal(await pageA.getByText('خالد').count(), 0);

    const round1 = await playRound(pageA, pageB, 'rock', 'scissors');
    assert.equal(round1.a.result, 'win');
    assert.equal(round1.b.result, 'lose');
    assert.equal(round1.a.my, '1');
    assert.equal(round1.a.opp, '0');
    assert.equal(round1.b.my, '0');
    assert.equal(round1.b.opp, '1');
    assert.equal(round1.a.showMe, 'rock');
    assert.equal(round1.a.showOpp, 'scissors');
    assert.equal(round1.b.showMe, 'scissors');
    assert.equal(round1.b.showOpp, 'rock');
    assert.match(await pageA.locator('.result-pill').innerText(), /فزت بالجولة/);
    assert.match(await pageB.locator('.result-pill').innerText(), /صاحبك فاز بالجولة/);
    await shot(pageA, 'reveal.png');

    await waitPhase(pageA, 'play');
    await waitPhase(pageB, 'play');
    const tied = await playRound(pageA, pageB, 'paper', 'paper');
    assert.equal(tied.a.result, 'tie');
    assert.equal(tied.b.result, 'tie');
    assert.equal(tied.a.my, '1');
    assert.equal(tied.a.opp, '0');
    assert.match(await pageA.locator('.result-pill').innerText(), /تعادل/);

    await waitPhase(pageA, 'play');
    await waitPhase(pageB, 'play');
    const round3 = await playRound(pageA, pageB, 'rock', 'scissors');
    assert.equal(round3.a.my, '2');
    assert.equal(round3.a.opp, '0');

    await waitPhase(pageA, 'play');
    await waitPhase(pageB, 'play');
    const round4 = await playRound(pageA, pageB, 'scissors', 'paper');
    assert.equal(round4.a.my, '3');
    assert.equal(round4.a.opp, '0');
    assert.equal(round4.b.my, '0');
    assert.equal(round4.b.opp, '3');

    await waitPhase(pageA, 'done', 8000);
    await waitPhase(pageB, 'done', 8000);
    await pageA.waitForSelector('[data-match="win"]');
    await pageB.waitForSelector('[data-match="lose"]');
    assert.match(await pageA.locator('[data-match="win"]').innerText(), /مبروك يا بطل/);
    assert.match(await pageB.locator('[data-match="lose"]').innerText(), /لعبة حلوة/);
    assert.match(await pageB.locator('[data-match="lose"]').innerText(), /المرة الجاية تفوز/);
    assert.match(await pageB.locator('[data-match="lose"]').innerText(), /عبدالعزيز/);
    await assertInViewport(pageA, pageA.locator('#rematch'));
    await assertInViewport(pageB, pageB.locator('#rematch'));
    assert.equal((await pageA.locator('#rematch').innerText()).trim(), 'العب مرة ثانية');
    assert.equal((await pageB.locator('#rematch').innerText()).trim(), 'العب مرة ثانية');
    await assertCredits(pageA);
    await assertCredits(pageB);
    await shot(pageA, 'winner.png');
    await shot(pageB, 'kind-loser.png');

    await pageB.locator('#rematch').click();
    await waitPhase(pageA, 'play');
    await waitPhase(pageB, 'play');
    const reset = await roomData(pageA);
    assert.equal(reset.my, '0');
    assert.equal(reset.opp, '0');
    const resetB = await roomData(pageB);
    assert.equal(resetB.my, '0');
    assert.equal(resetB.opp, '0');

    await pageB.close();
    await pageA.waitForFunction(() => {
      const banner = document.querySelector('.banner');
      return banner && banner.textContent.trim() === 'ننتظر صاحبك...';
    });
    await shot(pageA, 'waiting-friend.png');

    const pageB2 = await contextB.newPage();
    hook(pageB2, 'B2', errors);
    pageB2.setDefaultTimeout(10000);
    await pageB2.goto(BASE, { waitUntil: 'load' });
    await waitPhase(pageB2, 'play');
    await waitPhase(pageA, 'play');
    assert.equal((await roomData(pageA)).my, '0');
    const after = await playRound(pageA, pageB2, 'rock', 'scissors');
    assert.equal(after.a.my, '1');
    assert.equal(after.b.opp, '1');
    await waitPhase(pageA, 'play');
    await waitPhase(pageB2, 'play');

    assert.deepEqual(errors, []);
    console.log('e2e passed');
  } finally {
    if (browser) await browser.close();
    server.child.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
