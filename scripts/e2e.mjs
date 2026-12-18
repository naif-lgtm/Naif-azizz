import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { createGame, tickGame } = require('../src/engine.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const CREDIT = 'صُنعت بواسطة عبدالعزيز نايف الزامل';
const TITLE = 'لعبة ٢';

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function chromeLaunch() {
  const executablePath = process.env.CHROME_PATH
    || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  return {
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitForHttp(url, timeoutMs = 8000) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    await sleep(80);
  }
  throw lastErr || new Error(`Timed out waiting for ${url}`);
}

function connect(url) {
  return io(url, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}

function waitConnect(socket) {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('socket connect timeout')), 5000);
    socket.on('connect', () => {
      clearTimeout(t);
      resolve();
    });
    socket.on('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${event} ack timeout`)), 5000);
    socket.emit(event, payload, (res) => {
      clearTimeout(t);
      resolve(res);
    });
  });
}

function waitEvent(socket, event, pred, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`timeout waiting for ${event}`));
    }, timeoutMs);
    function onEvent(data) {
      if (!pred || pred(data)) {
        clearTimeout(t);
        socket.off(event, onEvent);
        resolve(data);
      }
    }
    socket.on(event, onEvent);
  });
}

function launchSpeed(level) {
  const game = createGame({
    mode: '1cpu',
    style: 'challenge',
    skin: 'smile',
    difficulty: 'medium',
    level,
    autoLevel: false,
  });
  const ball = game.balls[0];
  return { game, speed: Math.hypot(ball.vx, ball.vy), gainReady: true };
}

function assertExtremeCurve() {
  const easy = launchSpeed(9);
  const hot = launchSpeed(10);
  const nightmare = launchSpeed(15);
  assert(hot.speed > easy.speed * 1.25, `level 10 ball ${hot.speed} is not sharply faster than level 9 ${easy.speed}`);
  assert(nightmare.speed > hot.speed * 1.2, `level 15 ball ${nightmare.speed} is not sharply faster than level 10 ${hot.speed}`);
  assert(easy.game.monsters.every((m) => m.pattern !== 'inferno'), 'levels 1-9 should keep classic movement');
  assert(hot.game.monsters.every((m) => m.pattern === 'inferno'), 'level 10 targets should juke');
  assert(nightmare.game.monsters.every((m) => m.pattern === 'inferno'), 'level 15 targets should juke');
  assert(nightmare.game.paddles[0].w < easy.game.paddles[0].w, 'inferno paddle should be tighter');
  assert(nightmare.game.monsters.length > easy.game.monsters.length, 'inferno should spawn more targets');
  assert(Math.max(...nightmare.game.monsters.map((m) => m.maxHp)) >= 5, 'inferno monsters should have more HP');
  const tracked = nightmare.game.monsters[0];
  let previous = tracked.vx;
  let jerked = false;
  for (let i = 0; i < 150; i += 1) {
    tickGame(nightmare.game, 1 / 60);
    const current = nightmare.game.monsters.find((m) => m.id === tracked.id) || nightmare.game.bonuses.find((m) => m.id === tracked.id);
    if (!current) continue;
    if (Math.sign(current.vx) !== Math.sign(previous) || Math.abs(current.vx - previous) > 80) jerked = true;
    previous = current.vx;
  }
  assert(jerked, 'level 15 targets did not reverse or burst');
}

async function assertLiveInferno(url, sockets) {
  const clients = [];
  for (let i = 0; i < 2; i += 1) {
    const socket = connect(url);
    await waitConnect(socket);
    clients.push(socket);
    sockets.push(socket);
  }
  const created = await emitAck(clients[0], 'createRoom', {
    mode: '1v1',
    style: 'challenge',
    skin: 'smile',
    difficulty: 'medium',
    level: 15,
    autoLevel: true,
  });
  assert(created.room.level === 15, 'live room did not open at level 15');
  await emitAck(clients[1], 'joinRoom', { code: created.code });
  await emitAck(clients[0], 'startGame', {});
  const bags = clients.map(() => []);
  const offs = clients.map((socket, index) => {
    const onState = (snapshot) => bags[index].push(snapshot);
    socket.on('state', onState);
    return () => socket.off('state', onState);
  });
  await sleep(900);
  offs.forEach((off) => off());
  const shared = bags[0].find((snapshot) => bags[1].some((other) => other.frame === snapshot.frame && snapshot.monsters[0]));
  assert(shared, 'inferno clients did not share a frame');
  const twin = bags[1].find((other) => other.frame === shared.frame);
  const monster = shared.monsters[0];
  const twinMonster = twin.monsters.find((item) => item.id === monster.id);
  assert(twinMonster && twinMonster.x === monster.x && twinMonster.y === monster.y, 'inferno targets diverged online');
  assert(shared.level === 15 && String(shared.stageLabel).includes('١٥'), 'level 15 badge missing');
  const speed = Math.hypot(shared.balls[0].vx, shared.balls[0].vy);
  assert(speed > 650, `live level 15 ball too slow: ${speed}`);
  assert(shared.monsters.every((item) => item.pattern === 'inferno'), 'live targets are not in inferno pattern');
}

async function assertTargetsMoveTogether(clients) {
  const bags = clients.map(() => []);
  const offs = clients.map((socket, index) => {
    const onState = (snapshot) => bags[index].push(snapshot);
    socket.on('state', onState);
    return () => socket.off('state', onState);
  });
  await sleep(800);
  offs.forEach((off) => off());
  const [firstBag, secondBag] = bags;
  assert(firstBag.length > 4 && secondBag.length > 4, 'not enough synced frames to see moving targets');
  const shared = firstBag.find((snapshot) => secondBag.some((other) => other.frame === snapshot.frame && snapshot.monsters && snapshot.monsters[0]));
  assert(shared, 'clients did not share a target frame');
  const twin = secondBag.find((other) => other.frame === shared.frame);
  const monster = shared.monsters[0];
  const twinMonster = twin.monsters.find((item) => item.id === monster.id);
  assert(twinMonster && twinMonster.x === monster.x && twinMonster.y === monster.y, 'online targets are not in the same spot');
  const early = firstBag[0].monsters.find((item) => item.id === monster.id) || firstBag[0].monsters[0];
  const late = firstBag[firstBag.length - 1].monsters.find((item) => item.id === early.id);
  const bonusEarly = (firstBag[0].bonuses || [])[0];
  const bonusLate = bonusEarly && (firstBag[firstBag.length - 1].bonuses || []).find((item) => item.id === bonusEarly.id);
  const monsterMoved = late && (Math.abs(late.x - early.x) > 4 || Math.abs(late.y - early.y) > 2);
  const bonusMoved = bonusLate && (Math.abs(bonusLate.x - bonusEarly.x) > 4 || Math.abs(bonusLate.y - bonusEarly.y) > 2);
  assert(monsterMoved || bonusMoved, 'targets did not move over time');
  assert(shared.level >= 1 && shared.level <= 15, 'level out of range');
  assert(String(shared.stageLabel).startsWith('المستوى'), `level badge missing: ${shared.stageLabel}`);
}

async function assertLanguageUi(url) {
  const errors = [];
  const browser = await chromium.launch(chromeLaunch());
  try {
    await assertLanguageUiPage(browser, url, errors);
  } finally {
    await browser.close();
  }
}

async function assertLanguageUiPage(browser, url, errors) {
  const page = await browser.newPage({
    viewport: { width: 820, height: 1180 },
    locale: 'ar-SA',
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(() => localStorage.setItem('aziz-lang', 'ar'));
  await page.goto(url, { waitUntil: 'networkidle' });

  const arabic = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    title: document.querySelector('h1').textContent.trim(),
    credit: document.querySelector('.credit').textContent.trim(),
    toggle: document.querySelector('#btn-lang-home').textContent.trim(),
    rocket: document.querySelector('[data-skin="smile"] .skin-label').textContent.trim(),
    level: document.querySelector('[data-level="15"] .lvl-num').textContent.trim(),
  }));
  assert(arabic.lang === 'ar' && arabic.dir === 'rtl', `home should start Arabic RTL: ${JSON.stringify(arabic)}`);
  assert(arabic.title === 'لعبة ٢', `Arabic title missing: ${arabic.title}`);
  assert(arabic.credit === 'صُنعت بواسطة عبدالعزيز نايف الزامل', `Arabic credit missing: ${arabic.credit}`);
  assert(arabic.toggle.includes('EN'), `Arabic toggle should offer EN: ${arabic.toggle}`);
  assert(arabic.rocket === 'صاروخ مايل', `tilted rocket name missing: ${arabic.rocket}`);
  assert(arabic.level === '١٥', `Arabic level 15 missing: ${arabic.level}`);

  await page.locator('#btn-lang-home').click();
  const english = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    title: document.title,
    heading: document.querySelector('h1').textContent.trim(),
    credit: document.querySelector('.credit').textContent.trim(),
    toggle: document.querySelector('#btn-lang-home').textContent.trim(),
    rocket: document.querySelector('[data-skin="football"] .skin-label').textContent.trim(),
    wide: document.querySelector('[data-skin="star"] .skin-label').textContent.trim(),
    level: document.querySelector('[data-level="15"] .lvl-num').textContent.trim(),
  }));
  assert(english.lang === 'en' && english.dir === 'ltr', `English LTR missing: ${JSON.stringify(english)}`);
  assert(english.title === 'Game 2' && english.heading === 'Game 2', `English title missing: ${english.title}`);
  assert(english.credit === 'Created by Abdulaziz Naif Alzamil', `English credit missing: ${english.credit}`);
  assert(english.toggle.includes('عربي'), `English toggle should offer عربي: ${english.toggle}`);
  assert(english.rocket === 'Tall & Slim' && english.wide === 'Wide & Short', `rocket names missing: ${JSON.stringify(english)}`);
  assert(english.level === '15', `English level digits missing: ${english.level}`);

  await page.getByRole('button', { name: /1 vs 1/ }).click();
  await page.waitForSelector('#screen-online.active');
  const roomText = await page.locator('#screen-online').innerText();
  assert(roomText.includes('Create Room') && roomText.includes('Room code'), `room modal not English: ${roomText}`);
  assert((await page.evaluate(() => document.documentElement.dir)) === 'ltr', 'room modal lost LTR');

  await page.locator('#screen-online [data-back]').click();
  await page.waitForSelector('#screen-home.active');
  await page.locator('#btn-lang-home').click();
  await page.getByRole('button', { name: /واحد ضد الكمبيوتر/ }).click();
  await page.waitForSelector('#screen-game.active');
  await page.waitForFunction(() => window.__abdulaziz.getState()?.status === 'playing');
  const hudAr = await page.locator('#btn-menu').innerText();
  assert(hudAr.trim() === 'القائمة', `game HUD stayed translated: ${hudAr}`);
  const beside = await page.evaluate(() => {
    const mute = document.getElementById('btn-mute').getBoundingClientRect();
    const lang = document.getElementById('btn-lang').getBoundingClientRect();
    const gap = Math.min(Math.abs(mute.right - lang.left), Math.abs(lang.right - mute.left));
    return { gap, sameRow: Math.abs(mute.top - lang.top) < 14, dir: document.documentElement.dir };
  });
  assert(beside.dir === 'rtl' && beside.sameRow && beside.gap < 24, `language button is not beside sound: ${JSON.stringify(beside)}`);

  await page.locator('#btn-lang').click();
  await page.waitForFunction(() => document.documentElement.dir === 'ltr');
  const hudEn = await page.evaluate(() => ({
    menu: document.getElementById('btn-menu').textContent.trim(),
    restart: document.getElementById('btn-restart').textContent.trim(),
    stage: document.getElementById('hud-stage').textContent.trim(),
    credit: document.querySelector('.credit').textContent.trim(),
    hint: document.querySelector('.touch-hint').textContent.trim(),
    lang: window.__abdulaziz.getLang(),
  }));
  assert(hudEn.menu === 'Menu' && hudEn.restart === 'Restart', `English HUD missing: ${JSON.stringify(hudEn)}`);
  assert(hudEn.stage.startsWith('Level'), `English level badge missing: ${hudEn.stage}`);
  assert(hudEn.credit === 'Created by Abdulaziz Naif Alzamil', 'English credit missing in game');
  assert(hudEn.hint.includes('Slide your finger'), `English hint missing: ${hudEn.hint}`);
  assert(hudEn.lang === 'en', 'renderer language did not stick');

  const noisy = errors.filter((line) => !/favicon|Download the React DevTools/i.test(line));
  assert(noisy.length === 0, `console/page errors: ${noisy.join(' | ')}`);
}

async function shutdown(child) {
  if (!child || child.exitCode != null) return;
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 2500);
  await once(child, 'exit');
  clearTimeout(timer);
}

async function fillRoom(url, mode, count) {
  const clients = [];
  for (let i = 0; i < count; i += 1) {
    const c = connect(url);
    await waitConnect(c);
    clients.push(c);
  }
  const created = await emitAck(clients[0], 'createRoom', {
    mode,
    style: 'challenge',
    skin: 'smile',
    difficulty: 'easy',
    level: 4,
    autoLevel: true,
  });
  assert(created && created.ok, `${mode} createRoom failed: ${JSON.stringify(created)}`);
  assert(/^\d{4}$/.test(created.code), `${mode} room code is not 4 digits: ${created.code}`);
  assert(created.room && created.room.level === 4, `${mode} level was not stored`);
  for (let i = 1; i < count; i += 1) {
    const joined = await emitAck(clients[i], 'joinRoom', { code: created.code });
    assert(joined && joined.ok, `${mode} join failed for client ${i}: ${JSON.stringify(joined)}`);
    assert(joined.slot === i, `${mode} expected slot ${i}, got ${joined.slot}`);
  }
  const started = await emitAck(clients[0], 'startGame', {});
  assert(started && started.ok, `${mode} startGame failed: ${JSON.stringify(started)}`);
  const states = await Promise.all(clients.map((c) => waitEvent(c, 'state', (s) => s && s.paddles && s.paddles.length)));
  return { clients, code: created.code, states };
}

async function main() {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  child.stdout.on('data', (d) => { stdout += d.toString(); });
  child.stderr.on('data', (d) => { stdout += d.toString(); });

  const sockets = [];
  try {
    const home = await waitForHttp(`${url}/`);
    assert(home.status === 200, `GET / expected 200, got ${home.status}`);
    const html = await home.text();
    assert(html.includes(CREDIT), 'exact credit line missing from HTML');
    assert(!html.includes('عبد العزيز'), 'credit must not contain a space inside عبدالعزيز');
    assert(html.includes(`<title>${TITLE}</title>`), 'exact title missing');
    assert(html.includes(`>${TITLE}</h1>`), 'home heading missing');
    for (let n = 1; n <= 15; n += 1) {
      assert(html.includes(`data-level="${n}"`), `level ${n} selector missing`);
      assert(html.includes(`data-lobby-level="${n}"`), `lobby level ${n} missing`);
    }
    assert((html.match(/level-btn inferno/g) || []).length >= 12, 'inferno level badges missing');
    assertExtremeCurve();
    assert(html.includes('lang="ar"') && html.includes('dir="rtl"'), 'Arabic RTL attributes missing');
    assert(html.includes('واحد ضد واحد'), 'mode 1v1 label missing');
    assert(html.includes('اثنان ضد اثنان'), 'mode 2v2 label missing');
    assert(html.includes('واحد ضد الكمبيوتر'), 'mode 1cpu label missing');
    assert(html.includes('اثنان ضد الكمبيوتر'), 'mode 2cpu label missing');

    const health = await fetch(`${url}/health`);
    assert(health.ok, 'health check failed');

    const one = await fillRoom(url, '1v1', 2);
    sockets.push(...one.clients);
    assert(one.states[0].paddles.length === 2, '1v1 should have 2 paddles');
    const before = one.states[0].paddles.find((p) => p.slot === 0);
    one.clients[0].emit('paddle', { x: 0 });
    const moved = await waitEvent(
      one.clients[1],
      'state',
      (s) => {
        const paddle = s.paddles.find((p) => p.slot === 0);
        return paddle && Math.abs(paddle.x - before.minX) < 3;
      },
      4000,
    );
    assert(moved, '1v1 paddle sync failed');
    const peerBall = await waitEvent(one.clients[1], 'state', (s) => s.balls && s.balls.length > 0, 3000);
    assert(peerBall.balls[0].x > 0, '1v1 ball state missing');
    await assertTargetsMoveTogether(one.clients);

    const host = connect(url);
    await waitConnect(host);
    sockets.push(host);
    const leveled = await emitAck(host, 'createRoom', {
      mode: '1v1',
      style: 'coop',
      skin: 'smile',
      level: 8,
      autoLevel: true,
    });
    assert(leveled.room.level === 8, 'level 8 was not accepted');
    const levelGuest = connect(url);
    await waitConnect(levelGuest);
    sockets.push(levelGuest);
    await emitAck(levelGuest, 'joinRoom', { code: leveled.code });
    const levelWait = waitEvent(levelGuest, 'room', (room) => room && room.level === 10 && room.autoLevel === false);
    host.emit('configure', { level: 10, autoLevel: false });
    const leveledRoom = await levelWait;
    assert(leveledRoom.level === 10 && leveledRoom.autoLevel === false, 'host level selector did not sync');
    const wait15 = waitEvent(levelGuest, 'room', (room) => room && room.level === 15 && room.autoLevel === true);
    host.emit('configure', { level: 15, autoLevel: true });
    const room15 = await wait15;
    assert(room15.level === 15, 'level 15 was not accepted');
    await assertLiveInferno(url, sockets);

    const two = await fillRoom(url, '2v2', 4);
    sockets.push(...two.clients);
    assert(two.states[0].paddles.length === 4, '2v2 should have 4 paddles');
    two.clients[3].emit('paddle', { x: 1 });
    const synced = await waitEvent(
      two.clients[0],
      'state',
      (s) => {
        const paddle = s.paddles.find((p) => p.slot === 3);
        return paddle && Math.abs(paddle.x - paddle.maxX) < 4;
      },
      4000,
    );
    assert(synced, '2v2 paddle/state sync failed');

    const cpu = await fillRoom(url, '2cpu', 2);
    sockets.push(...cpu.clients);
    assert(cpu.states[0].paddles.length === 4, '2cpu should have 2 human + 2 AI paddles');
    assert(cpu.states[0].paddles.filter((p) => p.ai).length === 2, '2cpu should mark 2 AI paddles');
    cpu.clients[1].emit('paddle', { x: 0.15 });
    const cpuSync = await waitEvent(
      cpu.clients[0],
      'state',
      (s) => {
        const paddle = s.paddles.find((p) => p.slot === 1);
        if (!paddle) return false;
        const target = paddle.minX + 0.15 * (paddle.maxX - paddle.minX);
        return Math.abs(paddle.x - target) < 6;
      },
      4000,
    );
    assert(cpuSync, '2cpu paddle sync failed');
    await assertLanguageUi(url);

    console.log('e2e ok');
    console.log(`credit: ${CREDIT}`);
    console.log(`1v1 room ${one.code}, 2v2 room ${two.code}, 2cpu room ${cpu.code}`);
  } catch (err) {
    console.error('e2e failed:', err);
    console.error(stdout);
    process.exitCode = 1;
  } finally {
    for (const s of sockets) s.close();
    await shutdown(child);
    if (child.exitCode && child.exitCode !== 0 && process.exitCode !== 1) {
      console.error('server exited uncleanly', child.exitCode, stdout);
      process.exitCode = 1;
    } else if (process.exitCode !== 1) {
      console.log('server shutdown clean');
    }
  }
}

main();
