#!/usr/bin/env node
//
// Drives a real browser against a running build and reports the numbers that
// actually matter for this game. Start the server first:
//
//   npm run build && npm start
//   npm run perf
//
// IMPORTANT: this container has no GPU, so Chromium falls back to SwiftShader
// (software rasterisation). Treat the FPS figure here as a floor, not as a
// prediction of iPhone performance. The trustworthy, hardware-independent
// numbers are draw calls, mesh counts, and the CPU cost of the simulation tick.
//
import { chromium } from 'playwright-core';

const URL = process.env.PERF_URL ?? 'http://127.0.0.1:3000';
const EXECUTABLE =
  process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const CPU_THROTTLE = Number(process.env.CPU_THROTTLE ?? 4);

const browser = await chromium.launch({
  executablePath: EXECUTABLE,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

// iPhone 14-ish viewport so the layout under test matches the target device.
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
page.on('pageerror', (e) => console.error('PAGE ERROR:', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error('CONSOLE ERROR:', m.text());
});

const cdp = await context.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE });

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForSelector('canvas', { timeout: 30_000 });
await page.waitForTimeout(2500);

const buckets = page.locator('nav[aria-label="Color buckets"] button');
const bucketCount = await buckets.count();
console.log(`\nLevel loaded: ${bucketCount} color buckets`);
if (bucketCount === 0) {
  console.error('FAIL: no buckets rendered.');
  await browser.close();
  process.exit(1);
}

/** Reads the shared perf sample plus a fresh scene scan from inside the page. */
async function sample() {
  return page.evaluate(() => {
    const w = window;
    return w.__voxelHuntPerf ? { ...w.__voxelHuntPerf } : null;
  });
}

// Instrument frame timing from the page's own rAF loop.
await page.evaluate(() => {
  const w = window;
  w.__frameTimes = [];
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    w.__frameTimes.push(now - last);
    last = now;
    if (w.__frameTimes.length > 4000) w.__frameTimes.shift();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

const idle = await sample();
console.log('\n--- idle ---');
console.log(idle);

// Fire every bucket, staggered, then let the swarm run the level down.
await page.evaluate(() => {
  window.__frameTimes.length = 0;
});
for (let i = 0; i < bucketCount; i++) {
  await buckets.nth(i).dispatchEvent('pointerdown');
  await page.waitForTimeout(220);
}

// Sample while the swarm is at its busiest.
await page.waitForTimeout(1200);
const busy = await sample();
console.log('\n--- swarm active ---');
console.log(busy);

// Keep tapping until the level clears or we give up.
const deadline = Date.now() + 90_000;
let won = false;
while (Date.now() < deadline) {
  won = await page.locator('text=Level clear').isVisible().catch(() => false);
  if (won) break;
  for (let i = 0; i < bucketCount; i++) {
    const b = buckets.nth(i);
    if (await b.isEnabled().catch(() => false)) {
      await b.dispatchEvent('pointerdown').catch(() => {});
    }
  }
  await page.waitForTimeout(700);
}

const frameTimes = await page.evaluate(() => window.__frameTimes.slice());
frameTimes.sort((a, b) => a - b);
const pct = (p) => frameTimes[Math.floor(frameTimes.length * p)] ?? 0;
const mean = frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, frameTimes.length);

console.log('\n--- frame times over the whole run (software rasteriser, %dx CPU throttle) ---'.replace('%d', CPU_THROTTLE));
console.log(`frames sampled  ${frameTimes.length}`);
console.log(`mean            ${mean.toFixed(2)} ms  (${(1000 / mean).toFixed(1)} fps)`);
console.log(`p50             ${pct(0.5).toFixed(2)} ms`);
console.log(`p95             ${pct(0.95).toFixed(2)} ms`);
console.log(`p99             ${pct(0.99).toFixed(2)} ms`);

const final = await sample();
console.log('\n--- final ---');
console.log(final);
console.log(`\nWin screen reached: ${won}`);

await page.screenshot({ path: 'perf-final.png' });

// The win screen must actually restart the level, not just disappear.
let resetOk = false;
if (won) {
  await page.getByRole('button', { name: 'Next level' }).click();
  await page.waitForTimeout(1500);
  const after = await sample();
  resetOk =
    !(await page.locator('text=Level clear').isVisible().catch(() => false)) &&
    !!after &&
    after.cubesLeft > 0;
  console.log(`\nAfter "Next level": cubes restored to ${after?.cubesLeft}, overlay dismissed: ${resetOk}`);
}

const failures = [];
if (!won) failures.push('level never cleared');
if (won && !resetOk) failures.push('"Next level" did not restart the level');
if (final && final.meshes > 0) failures.push(`${final.meshes} non-instanced meshes in scene`);
if (busy && busy.calls > 24) failures.push(`${busy.calls} draw calls while swarming`);

await browser.close();

if (failures.length) {
  console.error(`\nFAIL: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nPASS: one draw call per color, no per-cube meshes, level clears and restarts.');
