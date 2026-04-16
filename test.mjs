import puppeteer from 'puppeteer';

(async () => {
  console.log("Starting Puppeteer test...");
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  try {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    page.on('console', msg => {
      if(msg.type() === 'error' || msg.type() === 'warning') {
        console.log('BROWSER_LOG:', msg.text());
      }
    });
    
    page.on('pageerror', err => {
      console.log('PAGE_ERROR:', err.toString());
    });
    
    await page.goto('http://localhost:3000');
    console.log("Navigated to localhost:3000");
    await sleep(2000);
    
    const elements = await page.$$('button');
    let clicked = false;
    for (const el of elements) {
      const text = await page.evaluate(e => e.textContent, el);
      if (text && text.includes('Trading en Direct')) {
        console.log("Clicking Trading en Direct");
        await el.click();
        clicked = true;
        break;
      }
    }
    
    if (!clicked) {
       console.log("Could not find button, brute force...");
       await page.click('header + div button:nth-of-type(2), aside button:nth-of-type(2), #root button:nth-of-type(2)');
    }
    
    await sleep(3000);
    console.log("Test finished.");
    await browser.close();
  } catch (e) {
    console.error("Puppeteer error:", e);
  }
})();
