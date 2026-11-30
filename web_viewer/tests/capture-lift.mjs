import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { chromium } from '@playwright/test';

const output = resolve(process.argv[2] ?? 'test-artifacts/lift-correction.png');
const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--configLoader', 'native', '--host', '127.0.0.1', '--port', '4176', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  let startup = '';
  preview.stdout.on('data', chunk => { startup += chunk.toString(); });
  preview.stderr.on('data', chunk => { startup += chunk.toString(); });
  for (let i = 0; i < 60 && !startup.includes('http://127.0.0.1:4176/'); i++) await new Promise(resolve => setTimeout(resolve, 500));
  if (!startup.includes('http://127.0.0.1:4176/')) throw new Error(`Preview failed: ${startup}`);
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:4176');
  await page.getByRole('button', { name: 'Spaces' }).click();
  await page.getByLabel('SELECT FLOOR').selectOption('common');
  await page.locator('.space-row').filter({ has: page.getByText('Lift', { exact: true }) }).click();
  await page.locator('.load-card').waitFor({ state: 'hidden', timeout: 120_000 });
  await page.waitForTimeout(800);
  await mkdir(dirname(output), { recursive: true });
  await page.screenshot({ path: output });
  console.log(`Captured ${output}`);
} finally {
  await browser?.close();
  preview.kill();
}
