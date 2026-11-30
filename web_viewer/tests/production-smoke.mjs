import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const origin = 'http://127.0.0.1:4175';
const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--configLoader', 'native', '--host', '127.0.0.1', '--port', '4175', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  let startupOutput = '';
  preview.stdout.on('data', chunk => { startupOutput += chunk.toString(); });
  preview.stderr.on('data', chunk => { startupOutput += chunk.toString(); });
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    ready = startupOutput.includes('http://127.0.0.1:4175/');
    if (ready) break;
    if (preview.exitCode !== null) break;
    await delay(500);
  }
  if (!ready) throw new Error(`Production preview did not start on port 4175: ${startupOutput}`);
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  const modelResponses = new Map();
  const errors = [];
  page.on('response', response => {
    const name = new URL(response.url()).pathname.split('/').pop();
    if (name?.endsWith('.glb')) modelResponses.set(name, response.status());
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(origin);
  const spaces = ['Room 626', 'Corridor 626', 'Room 822', 'Corridor 822', 'Yoga Hall', 'Yoga Hall Corridor', 'Lift'];
  for (const name of spaces) {
    await page.getByRole('button', { name: 'Spaces' }).click();
    if (name === 'Lift') await page.getByLabel('SELECT FLOOR').selectOption('common');
    else if (name.includes('822')) await page.getByLabel('SELECT FLOOR').selectOption('8');
    else if (name.includes('Yoga')) await page.getByLabel('SELECT FLOOR').selectOption('15');
    else await page.getByLabel('SELECT FLOOR').selectOption('6');
    await page.locator('.space-row').filter({ has: page.getByText(name, { exact: true }) }).click();
    await page.getByRole('heading', { name, exact: true }).waitFor();
    await page.locator('.load-card').waitFor({ state: 'hidden', timeout: 120_000 });
  }
  const expected = ['floor_6_room_626.glb', 'floor_6_corridor_626.glb', 'floor_8_room_822.glb', 'floor_8_corridor_822.glb', 'floor_15_yoga_hall.glb', 'floor_15_yoga_hall_corridor.glb', 'lift.glb'];
  const missing = expected.filter(name => modelResponses.get(name) !== 200);
  if (missing.length) throw new Error(`Optimized production models not loaded successfully: ${missing.map(name => `${name}=${modelResponses.get(name)}`).join(', ')}`);
  await page.getByRole('button', { name: 'Spaces' }).click();
  await page.getByLabel('SELECT FLOOR').selectOption('6');
  await page.locator('.space-row').filter({ has: page.getByText('Room 626', { exact: true }) }).click();
  await page.locator('.load-card').waitFor({ state: 'hidden', timeout: 120_000 });
  await page.getByRole('button', { name: 'Walk' }).click();
  const cameraMarker = page.locator('.minimap [data-position]');
  const startPosition = await cameraMarker.getAttribute('data-position');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(2200);
  await page.keyboard.up('KeyS');
  const finalPosition = await cameraMarker.getAttribute('data-position');
  if (!finalPosition || finalPosition === startPosition) throw new Error('Production first-person movement did not update the minimap position');
  const coordinates = finalPosition.split(',').map(Number);
  if (coordinates[2] <= 6.72) throw new Error(`Production movement remained clamped at the former model bound: z=${coordinates[2]}`);
  await page.getByRole('button', { name: 'Free-fly' }).click();
  const beforeFly = (await cameraMarker.getAttribute('data-position')).split(',').map(Number);
  await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  const afterRise = (await cameraMarker.getAttribute('data-position')).split(',').map(Number);
  if (afterRise[1] <= beforeFly[1]) throw new Error('Free-fly Space did not move upward');
  await page.keyboard.down('Control'); await page.waitForTimeout(500); await page.keyboard.up('Control');
  const afterLower = (await cameraMarker.getAttribute('data-position')).split(',').map(Number);
  if (afterLower[1] >= afterRise[1]) throw new Error('Free-fly Ctrl did not move downward');
  if (errors.length) throw new Error(`Production browser errors: ${errors.join(' | ')}`);
  console.log(`Production Edge smoke passed: ${expected.length} optimized GLBs returned HTTP 200 and loaded; Walk movement passed the former model bound; Free-fly Space/Ctrl updated the minimap; no page or console errors.`);
} finally {
  await browser?.close();
  preview.kill();
}
