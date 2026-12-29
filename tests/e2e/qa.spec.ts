import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
for (const goal of [10.78, 11.24])
  test("live " + goal, async ({ page: p }) => {
    await p.goto("/?low");
    await p.click("#start");
    const read = () =>
      p.evaluate(() => (window as any).__ROLLY_QA__.getSnapshot());
    await p.keyboard.down("w");
    for (const [target, op] of [
      [6.68, "down"],
      [goal, "up"],
    ] as const) {
      while (true) {
        const s = await read();
        if (s.position.z >= target || s.mode !== "PLAYING") {
          break;
        }
        await p.waitForTimeout(10);
      }
      await p.keyboard[op]("Space");
    }
    await p.waitForFunction(
      () =>
        ["FAILED", "WON"].includes(
          (window as any).__ROLLY_QA__.getSnapshot().mode,
        ),
      undefined,
      { timeout: 110000 },
    );
    const s = await read();
    writeFileSync(
      "evidence/auto-" + goal + ".json",
      JSON.stringify(s, null, 2),
    );
    expect(s.mode).toBe("WON");
  });
test("manual inputs and reset", async ({ page: p }) => {
  await p.goto("/?qaClock=manual&low");
  await p.click("#start");
  const step = (n: number) =>
    p.evaluate((n) => (window as any).__ROLLY_QA__.stepFixedTicks(n), n);
  await step(20);
  await p.keyboard.down("w");
  await step(168);
  await p.keyboard.down("Space");
  await step(73);
  await p.keyboard.up("Space");
  expect((await step(120)).checkpoint).toBe(true);
  await p.keyboard.up("w");
  await p.keyboard.press("r");
  expect((await step(18)).position.z).toBeCloseTo(16.8);
  await p.keyboard.press("Shift+r");
  expect((await step(18)).checkpoint).toBe(false);
  await p.keyboard.down("Space");
  await step(40);
  await p.keyboard.press("p");
  expect((await step(1)).mode).toBe("PAUSED");
  await p.keyboard.press("p");
  await p.keyboard.up("Space");
  expect((await step(60)).state).toBe("GROUND");
  await p.keyboard.down("w");
  expect((await step(105)).speed).toBeGreaterThan(2.5);
  await p.keyboard.down("s");
  await step(19);
  await p.screenshot({ path: "evidence/brake.jpg" });
  for (let i = 0; i < 20; i++) await p.keyboard.press("r");
  expect((await step(18)).position.z).toBeCloseTo(0);
});
test("short press crouch then grip", async ({ page: p }) => {
  await p.goto("/?qaClock=manual&low");
  await p.click("#start");
  const step = (n: number) =>
    p.evaluate((n) => (window as any).__ROLLY_QA__.stepFixedTicks(n), n);
  await step(20);
  await p.keyboard.press("Space");
  const early = await step(6),
    grip = await step(5),
    hold = await step(4),
    jump = await step(1);
  expect(early.joints.chest).toBeLessThan(0.23);
  expect(early.joints.grip).toBe(0);
  expect(Math.max(...grip.joints.gaps, ...hold.joints.gaps)).toBeLessThan(0.1);
  expect(jump.state).toBe("AIRBORNE");
  writeFileSync(
    "evidence/short.json",
    JSON.stringify([early, grip, hold, jump], null, 2),
  );
});
test("missed jump, retry, loss of canvas focus", async ({ page: p }) => {
  await p.goto("/?qaClock=manual&low");
  await p.click("#start");
  const step = (n: number) =>
    p.evaluate((n) => (window as any).__ROLLY_QA__.stepFixedTicks(n), n);
  await step(20);
  await p.keyboard.down("w");
  await step(100);
  await p.keyboard.down("Space");
  await step(20);
  await p.keyboard.press("Tab");
  expect((await step(10)).mode).toBe("PAUSED");
  await p.keyboard.up("w");
  await p.keyboard.up("Space");
  await p.keyboard.press("p");
  expect((await step(10)).charge).toBe(0);
  await p.keyboard.press("Shift+r");
  await step(20);
  await p.keyboard.down("w");
  expect((await step(480)).mode).toBe("FAILED");
  await p.screenshot({ path: "evidence/failure.jpg" });
  await p.click("#start");
  expect((await step(20)).mode).toBe("PLAYING");
});
