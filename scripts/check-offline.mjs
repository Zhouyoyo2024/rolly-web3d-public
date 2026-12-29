import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.ROLLY_CHROMIUM_PATH || (existsSync("/usr/lib/chromium/chromium")?"/usr/bin/chromium":undefined),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await p.context().setOffline(true);
  p.on("pageerror", console.error);
  await p.setContent(readFileSync("Rolly.html", "utf8"));
  await p.waitForSelector("#start:enabled");
  await p.click("#quality");
  await p.click("#start");
  await p.keyboard.down("w");
  await p.waitForFunction(
    () => parseFloat(document.querySelector("#speed").textContent) > 1,
  );
  await p.keyboard.up("w");
  await p.mouse.move(500, 300);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(600, 370);
  await p.mouse.up({ button: "right" });
  await p.mouse.wheel(0, 200);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.keyboard.press("Escape");
  assert.equal(await p.textContent("#result"), "休息一下");
  console.log(
    "Offline HTML loaded via setContent and drove, camera input and pause completed in",
    browser.version(),
  );
} finally {
  await browser.close();
}
