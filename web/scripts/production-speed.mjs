import { chromium } from "@playwright/test";

const mobile = process.argv[2] === "mobile";
const origin = "https://iamnutrition.netlify.app";
const browser = await chromium.launch();
try {
  for (const path of ["/", "/calculateur", "/tarifs", "/nutrition", "/exercice", "/objectifs", "/professionnels", "/boutique"]) {
    for (let trial = 1; trial <= 3; trial++) {
      const context = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
        serviceWorkers: "block", locale: "fr-CA"
      });
      const page = await context.newPage();
      const client = await context.newCDPSession(page);
      await client.send("Network.enable");
      await client.send("Network.setCacheDisabled", { cacheDisabled: true });
      if (mobile) {
        await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await client.send("Network.emulateNetworkConditions", {
          offline: false, latency: 100, downloadThroughput: 500000, uploadThroughput: 125000
        });
      }
      await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(2000);
        window.shifts = 0;
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) window.largest = [Math.round(e.startTime),
            e.url ? new URL(e.url).pathname : e.element?.tagName];
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.shifts += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      const response = await page.goto(origin + path, { timeout: 60000 });
      if (!response.ok() || new URL(page.url()).pathname !== path) throw Error(path);
      await page.waitForTimeout(3000);
      const result = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const resources = performance.getEntriesByType("resource");
        const bytes = resources.reduce((sum, e) => sum + e.transferSize, nav.transferSize);
        const biggest = resources.sort((a,b) => b.transferSize - a.transferSize)[0];
        return [Math.round(nav.responseStart), Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime),
          ...window.largest, +window.shifts.toFixed(3), Math.round(bytes/1000),
          new URL(biggest.name).pathname, Math.round(biggest.transferSize/1000),
          document.documentElement.scrollWidth - innerWidth];
      });
      console.log("B8DATA", JSON.stringify([path,trial,...result]));
      await context.close();
    }
  }
} finally {
  await browser.close();
}
