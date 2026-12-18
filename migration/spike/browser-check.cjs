const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('console', m => console.log('console:', m.text()));
  await p.goto('http://127.0.0.1:20343/chat');
  await p.waitForTimeout(1500);
  await p.fill('[data-testid=input]', 'hello');
  await p.click('[data-testid=send]');
  const t0 = Date.now(); const seen = [];
  for (let i = 0; i < 40; i++) { seen.push(await p.locator('[data-testid=msg-assistant]').textContent().catch(() => '')); await p.waitForTimeout(15); }
  console.log('partials:', [...new Set(seen)].slice(0, 8));
  console.log('final:', await p.locator('[data-testid=msg-assistant]').textContent(), 'status', await p.textContent('[data-testid=status]'));
  await b.close();
})();
