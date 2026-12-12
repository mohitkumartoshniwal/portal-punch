import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
fs.mkdirSync('evidence', { recursive: true });
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader'],
  ...(fs.existsSync(chromium.executablePath()) ? {} : { channel: 'msedge' }),
});
const results = [];
try {
  for (const [name, width, height] of [
    ['landing', 1440, 860],
    ['mobile', 390, 844],
    ['offline-model', 1024, 720],
    ['no-webgl', 800, 600],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      ignoreHTTPSErrors: true,
      isMobile: name === 'mobile',
      hasTouch: name === 'mobile',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 160));
    });
    if (name === 'offline-model')
      await page.route('**/glove.glb', (r) => r.abort());
    if (name === 'no-webgl')
      await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
      });
    await page.goto(process.argv[2] ?? 'https://127.0.0.1:43179/');
    await page
      .waitForFunction(
        () =>
          !document.querySelector('#status').textContent.includes('Opening'),
        null,
        { timeout: 12000 },
      )
      .catch(() => {});
    const msg = await page.locator('#status').textContent();
    if (name === 'landing' || name === 'mobile') {
      const canvas = page.locator('#scene-container canvas').first();
      assert.ok(await canvas.isVisible());
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      assert.equal(
        await page.evaluate(
          () =>
            window.navigator.xr?.isSessionSupported('immersive-vr') ?? false,
        ),
        false,
      );
    }
    const frames = await page.evaluate(async () => {
      await document.fonts.ready;
      let n = 0;
      const t = performance.now();
      await new Promise((resolve) => {
        function sample() {
          n++;
          if (performance.now() - t > 1200) resolve();
          else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      return Math.round((n * 1000) / (performance.now() - t));
    });
    const result = {
      name,
      width,
      height,
      msg,
      errors: errors.slice(0, 3),
      browserAnimationCallbacksPerSecond: frames,
    };
    results.push(result);
    console.log(result);
    await page.screenshot({ path: 'evidence/' + name + '.png' });
    if (name === 'landing' && process.env.CAPTURE_SOCIAL === '1') {
      await page.setViewportSize({ width: 1200, height: 630 });
      await page.waitForTimeout(450);
      await page.screenshot({
        type: 'jpeg',
        quality: 92,
        path: 'evidence/social-preview.jpg',
      });
    }
    assert.equal(await page.locator('#enter').isVisible(), false);
    await page.close();
  }
  fs.writeFileSync('evidence/preview.json', JSON.stringify(results, null, 2));
  for (const r of results.slice(0, 2)) {
    assert.equal(r.errors.length, 0);
    assert.match(r.msg, /headset/);
  }
  assert.match(results[2].msg, /could not load/);
  assert.match(results[3].msg, /WebGL/);
} finally {
  await browser.close();
}
