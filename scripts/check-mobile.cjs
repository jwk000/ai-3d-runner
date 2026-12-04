// PLAYWRIGHT_MODULE=/path/to/playwright node scripts/check-mobile.cjs http://127.0.0.1:4186
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of [{ width: 844, height: 390 }, { width: 640, height: 360 }, { width: 1280, height: 800 }]) {
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
      await page.goto(process.argv[2] || 'http://127.0.0.1:4186');
      await page.locator('#banner-cta').waitFor({ state: 'visible' });
      await page.evaluate(() => window.__game.engine.stop());
      await page.locator('#banner-cta').tap();
      const read = expression => page.evaluate(expression);
      assert.equal(await read(() => window.__game.state.phase), 'running');
      for (const action of ['left', 'right', 'jump', 'pause']) {
        const box = await page.locator(`[data-action="${action}"]`).boundingBox();
        assert(box && box.width >= 48 && box.height >= 48);
        assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height);
      }
      await page.locator('[data-action="left"]').tap();
      assert.equal(await read(() => window.__game.player.lane), 0);
      await page.locator('[data-action="left"]').tap();
      assert.equal(await read(() => window.__game.player.face), 1);
      await page.locator('[data-action="right"]').tap();
      assert.equal(await read(() => window.__game.player.face), 0);
      await page.locator('[data-action="jump"]').tap();
      assert.equal(await read(() => window.__game.player.isGrounded), false);
      await page.locator('[data-action="pause"]').tap();
      assert.equal(await read(() => window.__game.state.phase), 'paused');
      await page.locator('#banner-cta').tap();
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      assert.equal(await read(() => window.__game.state.phase), 'paused');
      await page.locator('#banner-cta').tap();
      await page.evaluate(() => {
        window.__game.fixedUpdate(1 / 60);
        window.__game.lateUpdate(1 / 60, 1);
        window.__game.engine.render();
      });
      await page.screenshot({ path: `/tmp/gap-runner-mobile-${viewport.width}.png` });
      assert.deepEqual(errors, []);
      console.log(`${viewport.width}x${viewport.height}: touch, turn/reverse, jump, pause/resume, background pause and resources passed`);
      await page.close();
    }
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(process.argv[2] || 'http://127.0.0.1:4186');
    assert.equal(await page.locator('.touch-controls').isVisible(), false);
    await page.close();
    console.log('Desktop: touch controls hidden');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
