import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const origin = 'http://127.0.0.1:4176';
const output = path.resolve('test-artifacts/exploration-acceptance');
const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--configLoader', 'native', '--host', '127.0.0.1', '--port', '4176', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  await mkdir(output, { recursive: true });
  let startup = '';
  preview.stdout.on('data', chunk => { startup += chunk.toString(); });
  preview.stderr.on('data', chunk => { startup += chunk.toString(); });
  for (let attempt = 0; attempt < 60 && !startup.includes(`${origin}/`); attempt++) {
    if (preview.exitCode !== null) break;
    await delay(500);
  }
  if (!startup.includes(`${origin}/`)) throw new Error(`Preview did not start: ${startup}`);
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1500, height: 940 } });
  const errors = [];
  const inputLog = [];
  await page.addInitScript(() => {
    window.__exploreInput = [];
    document.addEventListener('keydown', event => window.__exploreInput.push(`down:${event.code}`));
    document.addEventListener('keyup', event => window.__exploreInput.push(`up:${event.code}`));
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(origin);
  const spaces = [
    ['room-626', 'Room 626', '6'], ['corridor-626', 'Corridor 626', '6'],
    ['room-822', 'Room 822', '8'], ['corridor-822', 'Corridor 822', '8'],
    ['yoga-hall', 'Yoga Hall', '15'], ['yoga-corridor', 'Yoga Hall Corridor', '15'],
    ['lift', 'Lift', 'common'],
  ];
  for (const [id, name, floor] of spaces) {
    await page.getByRole('button', { name: 'Spaces' }).click();
    await page.getByLabel('SELECT FLOOR').selectOption(floor);
    await page.locator('.space-row').filter({ has: page.getByText(name, { exact: true }) }).click();
    await page.getByRole('heading', { name, exact: true }).waitFor();
    await page.locator('.load-card').waitFor({ state: 'hidden', timeout: 120_000 });
    await page.getByRole('button', { name: 'Walk' }).click();
    const marker = page.locator('.minimap [data-position]');
    await page.waitForTimeout(500);
    const start = await marker.getAttribute('data-position');
    if (!start) throw new Error(`${id}: no camera/minimap pose in Walk mode`);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(previous => document.querySelector('.minimap [data-position]')?.getAttribute('data-position') !== previous, start, { timeout: 3000 });
    await page.keyboard.up('KeyW');
    const walked = await marker.getAttribute('data-position');
    if (!walked || walked === start) throw new Error(`${id}: W did not move the Walk camera`);
    const canvas = page.locator('canvas');
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error(`${id}: canvas has no visible bounds`);
    const heading = await marker.getAttribute('transform');
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width / 2 + 70, bounds.y + bounds.height / 2 + 12, { steps: 4 }); await page.mouse.up();
    await page.waitForFunction(previous => document.querySelector('.minimap [data-position]')?.getAttribute('transform') !== previous, heading, { timeout: 3000 });
    const looked = await marker.getAttribute('transform');
    if (!looked || looked === heading) throw new Error(`${id}: mouse look did not update the minimap heading`);
    await page.screenshot({ path: path.join(output, `walk-${id}.png`) });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Free-fly' }).click();
    await page.getByRole('button', { name: 'Free-fly' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Free-fly' }).waitFor({ state: 'attached' });
    await page.waitForTimeout(600);
    await page.locator('canvas').focus();
    await canvas.dispatchEvent('pointerdown', { pointerType: 'mouse', button: 0, clientX: 400, clientY: 300 });
    await canvas.dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 400, clientY: 600 });
    await canvas.dispatchEvent('pointerup', { pointerType: 'mouse', clientX: 400, clientY: 600 });
    const beforeLookForward = await marker.getAttribute('data-position');
    await page.keyboard.down('KeyW');
    try { await page.waitForFunction(previous => { const before=previous?.split(',').map(Number); const after=document.querySelector('.minimap [data-position]')?.getAttribute('data-position')?.split(',').map(Number); return !!before&&!!after&&Math.hypot(after[0]-before[0],after[1]-before[1],after[2]-before[2])>.15; }, beforeLookForward, { timeout: 3000 }); }
    catch { throw new Error(`${id}: W did not move the pitched Free-fly camera (${beforeLookForward} -> ${await marker.getAttribute('data-position')})`); }
    await page.keyboard.up('KeyW');
    const beforeLookBack = await marker.getAttribute('data-position');
    await page.keyboard.down('KeyS');
    try { await page.waitForFunction(previous => { const before=previous?.split(',').map(Number); const after=document.querySelector('.minimap [data-position]')?.getAttribute('data-position')?.split(',').map(Number); return !!before&&!!after&&Math.hypot(after[0]-before[0],after[1]-before[1],after[2]-before[2])>.15; }, beforeLookBack, { timeout: 3000 }); }
    catch { throw new Error(`${id}: S did not move the pitched Free-fly camera (${beforeLookBack} -> ${await marker.getAttribute('data-position')})`); }
    await page.keyboard.up('KeyS');
    const before = (await marker.getAttribute('data-position')).split(',').map(Number);
    await page.keyboard.down('Space');
    try { await page.waitForFunction(previous => Number(document.querySelector('.minimap [data-position]')?.getAttribute('data-position')?.split(',')[1]) > previous, before[1], { timeout: 3000 }); }
    catch { inputLog.push(...await page.evaluate(() => window.__exploreInput)); throw new Error(`${id}: Space did not raise Free-fly camera (${before.join(',')} -> ${await marker.getAttribute('data-position')}; pressed=${await page.getByRole('button', { name: 'Free-fly' }).getAttribute('aria-pressed')}; pointerLock=${await page.evaluate(() => Boolean(document.pointerLockElement))}; inputs=${inputLog.slice(-8).join(',')})`); }
    await page.keyboard.up('Space');
    const after = (await marker.getAttribute('data-position')).split(',').map(Number);
    await page.screenshot({ path: path.join(output, `free-fly-${id}.png`) });
    if (id === 'room-626') {
      const beforeReset = await marker.getAttribute('data-position');
      await page.locator('.viewer-toolbar').getByRole('button', { name: 'Reset camera' }).click();
      await page.waitForTimeout(520);
      const afterReset = await marker.getAttribute('data-position');
      if (!beforeReset || !afterReset || beforeReset === afterReset) throw new Error('Reset camera did not ease back to the estimated exploration start');
    }
    await page.getByRole('button', { name: 'Orbit' }).click();
    console.log(`${id}: Walk, mouse-look, minimap sync, pitched Free-fly W/S, and vertical movement passed`);
  }
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`);
  console.log(`All seven spaces passed browser exploration checks; 14 screenshots saved to ${path.relative(process.cwd(), output)}.`);
} finally {
  await browser?.close();
  preview.kill();
}
