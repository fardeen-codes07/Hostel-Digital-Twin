import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('loads the digital twin shell and first model', async ({ page }) => {
  const criticalErrors: string[] = [];
  page.on('pageerror', error => criticalErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') criticalErrors.push(message.text()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Room 626' })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
  await expect(page.getByText('TEXTURED SURFACE MESH')).toBeVisible();
  await expect.poll(() => criticalErrors).toEqual([]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-artifacts/room-626-orbit.png' });
});

test('Lift before/after screenshots use the same viewer framing', async ({ page }) => {
  await page.goto('/?liftDisplayCorrection=off');
  await page.getByRole('button', { name: 'Spaces' }).click();
  await page.getByLabel('SELECT FLOOR').selectOption('common');
  await page.locator('.space-row').filter({ has: page.getByText('Lift', { exact: true }) }).click();
  await expect(page.getByRole('heading', { name: 'Lift' })).toBeVisible();
  await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
  await page.locator('.viewer-toolbar').getByRole('button', { name: 'Reset camera' }).click();
  await page.screenshot({ path: 'test-artifacts/lift-before-correction.png' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Spaces' }).click();
  await page.getByLabel('SELECT FLOOR').selectOption('common');
  await page.locator('.space-row').filter({ has: page.getByText('Lift', { exact: true }) }).click();
  await expect(page.getByRole('heading', { name: 'Lift' })).toBeVisible();
  await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
  await expect(page.getByText('The source Lift texture is very dark.', { exact: false })).toBeVisible();
  await page.locator('.viewer-toolbar').getByRole('button', { name: 'Reset camera' }).click();
  await page.screenshot({ path: 'test-artifacts/lift-display-correction.png' });
});

test('switches through all seven model assets', async ({ page }) => {
  await page.goto('/');
  const spaces = ['Room 626','Corridor 626','Room 822','Corridor 822','Yoga Hall','Yoga Hall Corridor','Lift'];
  for (const name of spaces) {
    await page.getByRole('button', { name: 'Spaces' }).click();
    if (name === 'Lift') await page.getByLabel('SELECT FLOOR').selectOption('common');
    else if (name.includes('822')) await page.getByLabel('SELECT FLOOR').selectOption('8');
    else if (name.includes('Yoga')) await page.getByLabel('SELECT FLOOR').selectOption('15');
    else await page.getByLabel('SELECT FLOOR').selectOption('6');
    await page.locator('.space-row').filter({ has: page.getByText(name, { exact: true }) }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-artifacts/${name.toLowerCase().replaceAll(' ','-')}.png` });
  }
});

test('lift buttons teleport to each COLMAP corridor start and return to the lift', async ({ page }) => {
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.goto('/');
  await page.getByRole('button',{name:'Spaces'}).click();
  await page.getByLabel('SELECT FLOOR').selectOption('common');
  await page.locator('.space-row').filter({has:page.getByText('Lift',{exact:true})}).click();
  await page.getByRole('button',{name:'Spaces'}).click();
  await page.getByRole('button',{name:'Walk'}).click();
  for(const [floor,name,expected,expectedYaw] of [
    [6,'Corridor 626','-2.624,0.184,-3.592',-2.616],
    [8,'Corridor 822','8.155,0.260,3.239',1.044],
    [15,'Yoga Hall Corridor','1.802,-0.015,-0.167',2.293],
  ] as const){
    await page.getByRole('button',{name:`Floor ${floor}`}).click();
    await expect(page.getByRole('heading',{name}).first()).toBeVisible();
    await expect(page.getByRole('button',{name:'Walk'})).toHaveAttribute('aria-pressed','true');
    const expectedValues=expected.split(',').map(Number);
    await page.waitForTimeout(1200);
    await expect.poll(async()=>{
      const value=await page.locator('.minimap path[data-position]').getAttribute('data-position');
      if(!value)return false;
      const actual=value.split(',').map(Number);
      return actual.every((number,index)=>Math.abs(number-expectedValues[index])<0.02);
    }, { message: `camera should land at the COLMAP start for floor ${floor}` }).toBe(true);
    await expect.poll(async()=>{
      const transform=await page.locator('.minimap path[data-position]').getAttribute('transform');
      const degrees=Number(transform?.match(/rotate\(([-\d.]+)/)?.[1]);
      return Number.isFinite(degrees)&&Math.abs(degrees-expectedYaw*180/Math.PI)<1;
    }, { message: `camera should face the registered COLMAP direction for floor ${floor}` }).toBe(true);
    await page.screenshot({path:`test-artifacts/lift-transition-floor-${floor}.png`});
    await expect(page.getByTestId('transition-prompt')).toContainText('Return to Lift');
    await page.getByTestId('transition-prompt').getByRole('button').click();
    await expect(page.getByRole('heading',{name:'Lift'})).toBeVisible();
    await expect.poll(async()=>{
      const transform=await page.locator('.minimap path[data-position]').getAttribute('transform');
      const degrees=Number(transform?.match(/rotate\(([-\d.]+)/)?.[1]);
      return Number.isFinite(degrees)&&Math.abs(degrees-.569*180/Math.PI)<1;
    }, { message: 'return to the lift should restore the lift camera direction' }).toBe(true);
    await expect(page.getByRole('button',{name:`Floor ${floor}`})).toBeVisible();
    await page.screenshot({path:`test-artifacts/lift-return-floor-${floor}.png`});
  }
  await expect.poll(()=>errors).toEqual([]);
});

test('unconfigured room doorway stays inactive until actual paired calibration is supplied', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Walk'}).click();
  await page.getByRole('button',{name:'Navigation'}).click();
  await page.getByLabel('CONNECTION',{exact:true}).selectOption('corridor-626-room-626');
  await expect(page.getByText('Room connections still need paired doorway calibration.')).toBeVisible();
  await expect(page.getByTestId('transition-prompt')).toHaveCount(0);
  await expect(page.locator('[data-testid="minimap-transition"][data-transition-id="corridor-626-room-626"]')).toHaveCount(0);
});

test('original COLMAP RGB point clouds render in all seven spaces and return to the textured surface', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  const spaces = ['Room 626','Corridor 626','Room 822','Corridor 822','Yoga Hall','Yoga Hall Corridor','Lift'];
  for (const name of spaces) {
    await page.getByRole('button', { name: 'Spaces' }).click();
    if (name === 'Lift') await page.getByLabel('SELECT FLOOR').selectOption('common');
    else if (name.includes('822')) await page.getByLabel('SELECT FLOOR').selectOption('8');
    else if (name.includes('Yoga')) await page.getByLabel('SELECT FLOOR').selectOption('15');
    else await page.getByLabel('SELECT FLOOR').selectOption('6');
    await page.locator('.space-row').filter({ has: page.getByText(name, { exact: true }) }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await page.getByRole('button', { name: 'Show COLMAP RGB-colored mesh' }).click();
    await expect(page.locator('.viewport')).toHaveAttribute('data-representation', 'rgb-mesh');
    await expect(page.locator('.view-corner')).toContainText('COLMAP RGB SURFACE');
    await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
    await page.getByRole('button', { name: 'Show original COLMAP RGB point cloud' }).click();
    await expect(page.locator('.viewport')).toHaveAttribute('data-representation', 'rgb-cloud');
    await expect(page.locator('.view-corner')).toContainText('ORIGINAL COLMAP RGB POINT CLOUD');
    await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-artifacts/rgb-cloud-${name.toLowerCase().replaceAll(' ','-')}.png` });
    if (name === 'Room 626') {
      await expect(page.getByRole('button', { name: 'Walk' })).toBeEnabled();
      await page.getByRole('button', { name: 'Walk' }).click();
      const cloudStart = await page.locator('.minimap [data-position]').getAttribute('data-position');
      await page.keyboard.down('KeyW'); await page.waitForTimeout(250); await page.keyboard.up('KeyW');
      await expect.poll(() => page.locator('.minimap [data-position]').getAttribute('data-position')).not.toBe(cloudStart);
      await page.getByRole('button', { name: 'Orbit' }).click();
    }
    await page.getByRole('button', { name: 'Show textured surface mesh' }).click();
    await expect(page.locator('.viewport')).toHaveAttribute('data-representation', 'surface');
    await expect(page.locator('.view-corner')).toContainText('TEXTURED SURFACE MESH');
  }
  expect(errors).toEqual([]);
});

test('COLMAP RGB surface mode loads all seven source-mesh copies', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  const spaces = ['Room 626','Corridor 626','Room 822','Corridor 822','Yoga Hall','Yoga Hall Corridor','Lift'];
  for (const name of spaces) {
    await page.getByRole('button', { name: 'Spaces' }).click();
    if (name === 'Lift') await page.getByLabel('SELECT FLOOR').selectOption('common');
    else if (name.includes('822')) await page.getByLabel('SELECT FLOOR').selectOption('8');
    else if (name.includes('Yoga')) await page.getByLabel('SELECT FLOOR').selectOption('15');
    else await page.getByLabel('SELECT FLOOR').selectOption('6');
    await page.locator('.space-row').filter({ has: page.getByText(name, { exact: true }) }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    if (await page.locator('.viewport').getAttribute('data-representation') !== 'rgb-mesh') {
      await page.getByRole('button', { name: 'Show COLMAP RGB-colored mesh' }).click();
    }
    await expect(page.locator('.viewport')).toHaveAttribute('data-representation', 'rgb-mesh');
    await expect(page.locator('.view-corner')).toContainText('COLMAP RGB SURFACE');
    await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
    if (name === 'Room 626') {
      await page.getByRole('button', { name: 'Walk' }).click();
      const marker = page.locator('.minimap [data-position]');
      const start = await marker.getAttribute('data-position');
      await page.keyboard.down('KeyS');
      await page.waitForTimeout(500);
      await page.keyboard.up('KeyS');
      const end = await marker.getAttribute('data-position');
      expect(end).not.toBe(start);
      await page.getByRole('button', { name: 'Orbit' }).click();
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-artifacts/rgb-surface-${name.toLowerCase().replaceAll(' ','-')}.png` });
  }
  expect(errors).toEqual([]);
});

test('captures the seven source copies for Meshopt quality comparison', async ({ page }) => {
  await page.route('**/models/meshopt/*', async route => {
    const asset = new URL(route.request().url()).pathname.split('/').pop();
    if (!asset) return route.abort();
    await route.fallback({ url: 'http://127.0.0.1:4174/' + encodeURIComponent(asset) });
  });
  await page.goto('/');
  const spaces = ['Room 626','Corridor 626','Room 822','Corridor 822','Yoga Hall','Yoga Hall Corridor','Lift'];
  for (const name of spaces) {
    await page.getByRole('button', { name: 'Spaces' }).click();
    if (name === 'Lift') await page.getByLabel('SELECT FLOOR').selectOption('common');
    else if (name.includes('822')) await page.getByLabel('SELECT FLOOR').selectOption('8');
    else if (name.includes('Yoga')) await page.getByLabel('SELECT FLOOR').selectOption('15');
    else await page.getByLabel('SELECT FLOOR').selectOption('6');
    await page.locator('.space-row').filter({ has: page.getByText(name, { exact: true }) }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-artifacts/source-${name.toLowerCase().replaceAll(' ','-')}.png` });
  }
});

test('view modes, overview, and calibration controls respond', async ({ page }) => {
  await page.goto('/');
  await page.locator('.viewport-load-card').waitFor({ state: 'visible', timeout: 120_000 });
  await page.locator('.viewport-load-card').waitFor({ state: 'hidden', timeout: 120_000 });
  await page.locator('.toast').waitFor({ state: 'hidden', timeout: 10_000 });
  await page.getByRole('button', { name: 'Top view' }).click();
  await expect(page.getByRole('button', { name: 'Top view' })).toHaveAttribute('aria-pressed','true');
  const topCanvasBounds = await page.locator('canvas').boundingBox();
  expect(topCanvasBounds).not.toBeNull();
  await page.mouse.move(topCanvasBounds!.x + topCanvasBounds!.width / 2, topCanvasBounds!.y + topCanvasBounds!.height / 2);
  await page.mouse.wheel(0, -320);
  await page.waitForTimeout(300);
  await page.locator('.viewer-toolbar').getByRole('button', { name: 'Reset camera' }).click();
  await page.screenshot({ path: 'test-artifacts/top-down-room-626.png' });
  await page.getByRole('button', { name: 'Walk' }).click();
  await page.waitForTimeout(500);
  await expect(page.getByText('level forward / back')).toBeVisible();
  await expect(page.locator('.minimap path[data-position]')).toHaveAttribute('data-position', /,/);
  const cameraMarker = page.locator('.minimap path[data-position]');
  const initialHeading = await cameraMarker.getAttribute('transform');
  await page.locator('canvas').dispatchEvent('pointerdown', { pointerType: 'mouse', button: 0, clientX: 400, clientY: 300 });
  await page.locator('canvas').dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 435, clientY: 300 });
  await page.locator('canvas').dispatchEvent('pointerup', { pointerType: 'mouse', clientX: 435, clientY: 300 });
  await expect.poll(() => cameraMarker.getAttribute('transform')).not.toBe(initialHeading);
  await page.screenshot({ path: 'test-artifacts/first-person-room-626.png' });
  const startPosition = await cameraMarker.getAttribute('data-position');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyS');
  await expect.poll(() => cameraMarker.getAttribute('data-position')).not.toBe(startPosition);
  const movedPosition = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(2600);
  await page.keyboard.up('KeyS');
  await expect.poll(() => cameraMarker.getAttribute('data-position')).not.toBe(movedPosition.join(','));
  const unrestrictedPosition = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  expect(unrestrictedPosition[2]).toBeGreaterThan(6.72);
  await page.getByRole('button', { name: 'Free-fly' }).click();
  const beforeRise = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  await page.keyboard.down('Space');
  await page.waitForTimeout(350); await page.keyboard.up('Space');
  const risen = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  expect(risen[1]).toBeGreaterThan(beforeRise[1]);
  await page.keyboard.down('Control'); await page.waitForTimeout(350); await page.keyboard.up('Control');
  const lowered = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  expect(lowered[1]).toBeLessThan(risen[1]);
  const canvas = page.locator('canvas');
  await canvas.dispatchEvent('pointerdown', { pointerType: 'mouse', button: 0, clientX: 400, clientY: 300 });
  await canvas.dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 400, clientY: 600 });
  await canvas.dispatchEvent('pointerup', { pointerType: 'mouse', clientX: 400, clientY: 600 });
  const beforeLookDown = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW');
  const movedLookDown = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  expect(movedLookDown[1]).toBeLessThan(beforeLookDown[1] - 0.2);
  const beforeLookBack = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  await page.keyboard.down('KeyS'); await page.waitForTimeout(500); await page.keyboard.up('KeyS');
  const movedLookBack = (await cameraMarker.getAttribute('data-position'))!.split(',').map(Number);
  expect(movedLookBack[1]).toBeGreaterThan(beforeLookBack[1] + 0.2);
  await page.getByRole('button', { name: 'Walk' }).click();
  const map = page.locator('.minimap > svg');
  const initialView = await map.getAttribute('viewBox');
  await page.getByRole('button', { name: 'Zoom minimap in' }).click();
  await expect(map).not.toHaveAttribute('viewBox', initialView!);
  await page.getByRole('button', { name: 'Recenter minimap' }).click();
  await expect(map).toHaveAttribute('viewBox', initialView!);
  const mapBounds = await map.boundingBox();
  expect(mapBounds).not.toBeNull();
  await page.mouse.move(mapBounds!.x + mapBounds!.width / 2, mapBounds!.y + mapBounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(mapBounds!.x + mapBounds!.width / 2 + 32, mapBounds!.y + mapBounds!.height / 2 + 18, { steps: 3 });
  await page.mouse.up();
  await expect(map).not.toHaveAttribute('viewBox', initialView!);
  await page.getByRole('button', { name: 'Recenter minimap' }).click();
  await expect(map).toHaveAttribute('viewBox', initialView!);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Walk' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Orbit' }).click();
  await page.getByRole('group', { name: 'View mode' }).getByRole('button', { name: 'Overview' }).click();
  await expect(page.getByText('Captured environments')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom overview in' }).click();
  await expect(page.locator('.dollhouse-actions output')).toHaveText('115%');
  await page.getByRole('button', { name: 'Fit overview' }).click();
  await expect(page.locator('.dollhouse-actions output')).toHaveText('100%');
  await page.screenshot({ path: 'test-artifacts/dollhouse-overview.png' });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Calibration mode').check();
  await expect(page.getByText('SPACE CALIBRATION')).toBeVisible();
  const xSlider = page.locator('.calibration-panel .pose-slider').first().locator('input');
  await xSlider.focus();
  await xSlider.press('ArrowRight');
  await expect(xSlider).toHaveValue('1');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hostel-twin-calibration-v1') || '{}')['room-626'].position[0])).toBe(1);
  const downloadReady = page.waitForEvent('download');
  await page.locator('.calibration-actions').getByRole('button', { name: 'Export' }).click();
  const exported = await downloadReady;
  expect(exported.suggestedFilename()).toBe('hostel-calibration.json');
  const exportedJson = JSON.parse(await readFile((await exported.path())!, 'utf8'));
  expect(exportedJson['room-626'].position[0]).toBe(1);
  const importedPose = { 'room-626': { position: [2, 0, 0], rotation: [0, 0, 0], scale: 1 } };
  await page.locator('.import-button input').setInputFiles({ name: 'calibration.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(importedPose)) });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hostel-twin-calibration-v1') || '{}')['room-626'].position[0])).toBe(2);
  await expect(xSlider).toHaveValue('2');
});

test('fullscreen control enters and exits fullscreen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Fullscreen' }).click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
});

test('viewer settings change quality, lighting, look controls and persist locally', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Render quality').selectOption('performance');
  await expect(page.locator('.viewport')).toHaveAttribute('data-render-quality', 'performance');
  const lighting = page.getByLabel('Scene lighting');
  await lighting.focus();
  await lighting.press('ArrowRight');
  await expect(lighting).toHaveValue('1.1');
  const sensitivity = page.getByLabel('Look sensitivity');
  await sensitivity.focus();
  await sensitivity.press('ArrowRight');
  await expect(sensitivity).toHaveValue('1.1');
  await page.getByLabel('Pointer lock on click').uncheck();
  const walkingSpeed = page.locator('#settings-walk-speed');
  await walkingSpeed.focus();
  await walkingSpeed.press('ArrowRight');
  await expect(walkingSpeed).toHaveValue('1.1');
  await page.getByLabel('Debug overlays').check();
  await expect(page.locator('.viewport-debug')).toContainText('FPS');
  await expect(page.locator('.viewport-debug')).toContainText('Load');
  await page.getByRole('checkbox', { name: 'Minimap' }).uncheck();
  await expect(page.locator('.toast')).toContainText('Viewer settings saved');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hostel-twin-viewer-settings-v1') || '{}'))).toEqual({ quality: 'performance', lighting: 1.1, cameraSensitivity: 1.1, pointerLock: false, walkSpeed: 1.1, debug: true, minimap: false });
  await page.reload();
  await expect(page.locator('.viewport')).toHaveAttribute('data-render-quality', 'performance');
  await expect(page.locator('.viewport-debug')).toContainText('draws');
  await expect(page.locator('.minimap')).toHaveCount(0);
});

test('failed model requests show a useful error state', async ({ page }) => {
  await page.route('**/models/meshopt/floor_6_room_626.glb', route => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Unable to load this reconstruction');
});

test('navigation reports uncalibrated links and permits explicit graph edits', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Navigate' }).click();
  await expect(page.getByText('NOT CALIBRATED', { exact: true })).toBeVisible();
  const activeSpace = await page.locator('.panel-top h1').innerText();
  await page.getByLabel('DESTINATION', { exact: true }).selectOption(activeSpace === 'Room 626' ? 'room-822' : 'room-626');
  await page.getByLabel('Relative route cost').fill('5.5');
  await page.getByLabel('I measured this connection').check();
  await page.getByRole('button', { name: 'Save measured connection' }).click();
  await expect(page.getByText('calibrated', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Calculate route' }).first().click();
  await expect(page.getByText('ROUTE FOUND')).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hostel-twin-navigation-v1') || '[]')[0]?.cost)).toBe(5.5);
});

test('metadata-start lift destinations are not reported as measured A-star routes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Spaces'}).click();
  await page.getByLabel('SELECT FLOOR').selectOption('common');
  await page.locator('.space-row').filter({has:page.getByText('Lift',{exact:true})}).click();
  await page.getByRole('button',{name:'Navigate'}).click();
  await page.getByLabel('DESTINATION',{exact:true}).selectOption('corridor-626');
  await page.getByRole('button',{name:'Calculate route'}).first().click();
  await expect(page.getByText('NOT CALIBRATED',{exact:true})).toBeVisible();
  await expect(page.getByText('ROUTE FOUND',{exact:true})).toHaveCount(0);
});

test('adds a locally saved estimated POI and focuses its marker', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Points of interest' }).click();
  await page.getByLabel('NAME').fill('Test marker');
  await page.getByLabel('DESCRIPTION').fill('Browser verification point');
  await page.getByLabel('X position in source model units').fill('1.2');
  await page.getByLabel('CATEGORY').selectOption('entrance');
  await page.getByRole('button', { name: 'Save POI' }).click();
  const marker = page.locator('.space-row').filter({ hasText: 'Test marker' });
  await expect(marker).toBeVisible();
  await expect(marker).toContainText('estimated');
  await expect(page.locator('.load-card')).toBeHidden({ timeout: 120_000 });
  await marker.click();
  await expect(page.locator('.poi-row.selected')).toContainText('Test marker');
  await marker.getByRole('button', { name: 'Edit Test marker' }).click();
  await page.getByLabel('DESCRIPTION').fill('Updated browser verification point');
  await page.getByLabel('X position in source model units').fill('2.4');
  await page.getByRole('button', { name: 'Update POI' }).click();
  await expect(marker).toContainText('Updated browser verification point');
  await expect(marker).toContainText('2.4');
  await marker.getByRole('button', { name: 'Delete Test marker' }).click();
  await expect(marker).toHaveCount(0);
});

test('within-space routing requires calibrated POIs and draws a measured route', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Points of interest' }).click();
  await page.getByLabel('NAME').fill('Entry point');
  await page.getByLabel('I verified these coordinates').check();
  await page.getByRole('button', { name: 'Save POI' }).click();
  await page.getByLabel('NAME').fill('Desk point');
  await page.locator('input[type="number"]').first().fill('2');
  await page.getByRole('button', { name: 'Save POI' }).click();
  await page.getByRole('button', { name: 'Navigation' }).click();
  await page.getByLabel('START POI',{exact:true}).selectOption({ label: 'Entry point' });
  await page.getByLabel('DESTINATION POI',{exact:true}).selectOption({ label: 'Desk point' });
  await page.getByLabel('I measured this walkable link').check();
  await page.getByRole('button', { name: 'Save local link' }).click();
  await page.getByRole('button', { name: 'Find within-space route' }).click();
  await expect(page.getByText('Entry point → Desk point')).toBeVisible();
  await expect(page.locator('.minimap polyline')).toHaveAttribute('points', /,/);
});

test('automatic POI routing reports distances, draws dotted arrows, and detours around a configured obstacle', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Points of interest'}).click();
  await page.getByLabel('NAME').fill('Bed');
  await page.getByLabel('I verified these coordinates').check();
  await page.getByLabel('X position in source model units').fill('0');
  await page.getByLabel('Y position in source model units').fill('1');
  await page.getByLabel('Z position in source model units').fill('0');
  await page.getByRole('button',{name:'Save POI'}).click();
  await page.getByLabel('NAME').fill('Table');
  await page.getByLabel('X position in source model units').fill('4');
  await page.getByLabel('Y position in source model units').fill('1');
  await page.getByLabel('Z position in source model units').fill('0');
  await page.getByRole('button',{name:'Save POI'}).click();
  await page.getByRole('button',{name:'Navigation'}).click();
  await page.getByLabel('Automatic route start POI').selectOption({label:'Bed · calibrated'});
  await page.getByLabel('Automatic route destination POI').selectOption({label:'Table · calibrated'});
  await page.getByRole('button',{name:'Calculate route'}).last().click();
  await expect(page.locator('.automatic-route-result')).toContainText('DIRECT · OBSTACLES NOT VERIFIED');
  await expect(page.locator('.automatic-route-result')).toContainText('4.00 model units');
  await expect(page.locator('.viewport')).toHaveAttribute('data-route-active','true');
  await expect(page.locator('.minimap')).toBeVisible();
  await expect(page.locator('.minimap polyline')).toHaveAttribute('points',/,/);
  await expect(page.locator('.minimap polyline')).toHaveAttribute('stroke-dasharray','2 1.3');
  await page.getByLabel('Blocked zone label').fill('Wall');
  await page.getByLabel('Blocked zone X').fill('2');
  await page.getByLabel('Blocked zone Z').fill('0');
  await page.getByLabel('Blocked zone radius').fill('0.6');
  await page.getByRole('button',{name:'Add blocked zone'}).click();
  await page.getByRole('button',{name:'Calculate route'}).last().click();
  await expect(page.locator('.automatic-route-result')).toContainText('APPROXIMATE ROUTE');
  const values=await page.locator('.route-metrics').innerText();
  expect(values).toContain('Straight line');expect(values).toContain('Walking distance');expect(values).toContain('Estimated time');expect(values).toContain('Segments');
  const walk=Number(values.match(/Walking distance\s+([\d.]+)/)?.[1]);
  expect(walk).toBeGreaterThan(4);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('hostel-twin-route-overrides-v1')||'{}')['room-626'].blockedZones.length)).toBe(1);
  await page.getByRole('button',{name:'Close panel'}).click();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.locator('.viewer-toolbar').getByRole('button',{name:'Show COLMAP RGB-colored mesh'}).click();
  await expect(page.locator('.viewport')).toHaveAttribute('data-representation','rgb-mesh');
  await expect(page.getByLabel('Loading reconstruction')).toHaveCount(0);
  await page.waitForTimeout(1000);
  await expect(page.locator('.viewport')).toHaveAttribute('data-route-active','true');
  await page.screenshot({path:'test-artifacts/automatic-route-obstacle-detour-rgb-mesh.png'});
});

test('E and the navigation return control unwind lift history to the exact previous space', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Spaces'}).click();
  await page.getByLabel('SELECT FLOOR').selectOption('common');
  await page.locator('.space-row').filter({has:page.getByText('Lift',{exact:true})}).click();
  await page.getByRole('button',{name:'Spaces'}).click();
  await page.getByRole('button',{name:'Floor 6'}).click();
  await expect(page.getByRole('heading',{name:'Corridor 626'})).toBeVisible();
  const corridorStart=await page.locator('.minimap path[data-position]').getAttribute('data-position');
  await page.getByRole('button',{name:'Navigation'}).click();
  const returnButton=page.getByRole('button',{name:/Return to previous location/});
  await expect(returnButton).toBeEnabled();await expect(page.getByText('Return to Lift',{exact:true})).toBeVisible();
  await page.getByLabel('Blocked zone label').fill('E');
  await page.keyboard.press('e');
  await expect(page.getByRole('heading',{name:'Corridor 626'})).toBeVisible();
  await expect(returnButton).toBeEnabled();
  await page.getByRole('button',{name:'Close panel'}).click();
  await page.locator('canvas').focus();await page.keyboard.press('KeyE');
  await expect(page.getByRole('heading',{name:'Lift'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Floor 6'})).toBeVisible();
  await expect.poll(()=>page.locator('.minimap path[data-position]').getAttribute('data-position')).toBe('-0.250,0.495,0.846');
  await page.getByRole('button',{name:'Navigation'}).click();
  await expect(page.getByRole('button',{name:/Return to previous location/})).toBeDisabled();
});

test('mobile layout keeps the viewer and model controls available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Walk' }).click();
  await expect(page.locator('.walk-pad')).toBeVisible();
  const cameraMarker = page.locator('.minimap [data-position]');
  const initialHeading = await cameraMarker.getAttribute('transform');
  const canvas = page.locator('canvas');
  await canvas.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 81, clientX: 100, clientY: 100 });
  await canvas.dispatchEvent('pointermove', { pointerType: 'touch', pointerId: 81, clientX: 135, clientY: 108 });
  await canvas.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 81, clientX: 135, clientY: 108 });
  await expect.poll(() => cameraMarker.getAttribute('transform')).not.toBe(initialHeading);
  const initialPosition = await cameraMarker.getAttribute('data-position');
  const backward = page.getByRole('button', { name: 'Move S' });
  await backward.dispatchEvent('pointerdown');
  await page.waitForTimeout(400);
  await backward.dispatchEvent('pointerup');
  await expect.poll(() => cameraMarker.getAttribute('data-position')).not.toBe(initialPosition);
  await page.screenshot({ path: 'test-artifacts/mobile-room-626.png' });
});

test('tablet layout keeps navigation and the viewer inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Walk' })).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByLabel('Render quality')).toBeVisible();
  const noHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noHorizontalOverflow).toBe(true);
  await page.screenshot({ path: 'test-artifacts/tablet-room-626.png' });
});

test('primary controls and form fields expose accessible names and keyboard focus', async ({ page }) => {
  await page.goto('/');
  const unnamedButtons = await page.locator('button').evaluateAll(elements => elements.filter(element => !element.getAttribute('aria-label') && !element.textContent?.trim()).map(element => element.outerHTML));
  expect(unnamedButtons).toEqual([]);
  const unlabeledFields = await page.locator('input:not([type="hidden"]), select, textarea').evaluateAll(elements => elements.filter(element => {
    const id = element.id;
    return !element.getAttribute('aria-label') && !element.getAttribute('aria-labelledby') && !(id && document.querySelector(`label[for="${CSS.escape(id)}"]`));
  }).map(element => element.outerHTML));
  expect(unlabeledFields).toEqual([]);
  await page.getByRole('button', { name: 'Spaces' }).focus();
  await page.keyboard.press('Tab');
  const focusVisible = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle !== 'none');
  expect(focusVisible).toBe(true);
});
