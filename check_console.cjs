const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', msg => console.log('BROWSER CONSOLE:', msg.text()));
  page.on('pageerror', error => console.log('BROWSER ERROR:', error.message));
  try {
    await page.goto('http://localhost:5173', { waitUntil: 'load' });
    await page.waitForTimeout(4000);
    const tabs = await page.$$('button');
    for (const tab of tabs) {
      if ((await tab.innerText()).includes('Terminal Pro')) {
        await tab.click();
        console.log('Clicked Terminal Pro');
        break;
      }
    }
    await page.waitForTimeout(5000);
  } catch (err) {
    console.error('SCRIPT ERROR:', err);
  } finally {
    await browser.close();
  }
})();
