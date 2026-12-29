import { test, expect, beforeAll } from "vitest";
import R from "@dimforge/rapier3d-compat";
import { Game } from "../../src/Game";
import { C } from "../../src/Config";
beforeAll(async () => {
  await R.init();
});
function run(g: Game, n: number) {
  while (n-- > 0) g.step();
}
test("route", () => {
  for (const band of [7.5, 6.8]) {
    C.chargeDrag = band === 7.5 ? 0.2 : 0.1;
    C.airDrag = C.chargeDrag / 2;
    const ok = [];
    for (let n = 55; n <= 90; n++) {
      const g = new Game();
      run(g, 20);
      g.edges.push(["w", true]);
      run(g, 120);
      expect(g.speed).toBeGreaterThan(2.5);
      while (g.pos.z < band && g.tick < 300) g.step();
      g.edges.push([" ", true]);
      run(g, n);
      g.edges.push([" ", false]);
      const release = g.pos.z;
      run(g, 500);
      const land = g.events.find((e) => e.name === "land" && e.z > 12);
      if (release <= 11.6 && land && land.z >= 14.52 && g.mode === "WON")
        ok.push(n);
      g.dispose();
    }
    require("node:fs").writeFileSync(
      "evidence/route-" + band + ".json",
      JSON.stringify(ok),
    );
    if (band === 6.8) expect(ok.length).toBeGreaterThanOrEqual(12);
  }
});
const flat = (): Game => {
  const g = new Game([["flat", 0, 10, 50, 70, 0, 0.45]]);
  run(g, 20);
  return g;
};
test("inertia and brake", () => {
  const g = flat();
  g.edges.push(["w", true]);
  run(g, 120);
  const s = g.speed,
    z = g.pos.z;
  g.edges.push(["w", false]);
  run(g, 66);
  expect(g.speed).toBeLessThan(s);
  expect(g.speed).toBeGreaterThan(1);
  expect(g.pos.z).toBeGreaterThan(z);
  g.edges.push(["s", true]);
  run(g, 12);
  expect(g.face).toBe(12);
  run(g, 100);
  expect(g.speed).toBeLessThan(0.05);
  g.dispose();
});
test("mirror steering", () => {
  for (const key of ["a", "d"]) {
    const g = flat();
    g.edges.push(["w", true]);
    run(g, 55);
    g.edges.push([key, true]);
    run(g, 60);
    expect(g.pos.x * (key === "a" ? 1 : -1)).toBeGreaterThan(0.25);
    g.dispose();
  }
});
test("short, full, airborne input and landing", () => {
  for (const n of [0, 7, 69, 120]) {
    const g = flat();
    g.edges.push([" ", true]);
    run(g, n);
    g.edges.push([" ", false]);
    run(g, 17);
    expect(g.jump).toBe(true);
    g.edges.push([" ", true], [" ", false]);
    let peak = g.pos.y;
    for (let i = 0; i < 110; i++) {
      g.step();
      peak = Math.max(g.pos.y, peak);
    }
    expect(peak).toBeCloseTo(n >= 69 ? 2.51 : n ? 0.718 + 0.47 : 1.1, 1);
    expect(g.events.filter((e) => e.name === "jump")).toHaveLength(1);
    expect(g.state).toBe("GROUND");
    g.dispose();
  }
});
test("braking cancels jump", () => {
  const g = flat();
  g.edges.push([" ", true]);
  run(g, 38);
  g.edges.push(["s", true], [" ", false]);
  run(g, 40);
  expect(g.q).toBe(0);
  expect(g.events.some((e) => e.name === "jump")).toBe(false);
  g.dispose();
});
test("fall and loss of balance", () => {
  for (const turn of [true, false]) {
    const g = turn ? flat() : new Game([["edge", 0, -3, 8, 10, 0, 0.45]]);
    g.edges.push(["w", true]);
    run(g, 360);
    if (turn) {
      g.edges.push(["a", true]);
      run(g, 140);
    }
    expect(g.mode).toBe("FAILED");
    expect(g.reason).toBe(turn ? "转弯失衡" : "掉下平台");
    g.dispose();
  }
});
test("wall CCD", () => {
  const g = new Game([
    ["floor", 0, 5, 20, 40, 0, 0.45],
    ["wall", 0, 14.2, 15, 0.4, 4, 4],
  ]);
  g.edges.push(["w", true]);
  run(g, 400);
  expect(g.pos.z).toBeLessThan(13.31);
  expect(g.pos.z).toBeGreaterThan(13);
  expect(g.events.some((e) => e.name === "hit")).toBe(true);
  g.dispose();
});
test("recover at warning", () => {
  for (const high of [false, true]) {
    const g = flat();
    g.edges.push(["w", true]);
    run(g, high ? 340 : 68);
    g.edges.push(["a", true]);
    if (high) {
      for (let i = 0; i < 120 && Math.abs(g.lean) < 40; i++) g.step();
      expect(g.lean).toBeGreaterThanOrEqual(40);
    } else run(g, 20);
    g.edges.push(["a", false]);
    run(g, 100);
    expect(g.mode).toBe("PLAYING");
    expect(Math.abs(g.lean)).toBeLessThan(4);
    g.dispose();
  }
});
test("edge grace is bounded", () => {
  for (const delay of [6, 7]) {
    const g = new Game([["edge", 0, -5, 8, 10, 0, 0.45]], -2, 4.1);
    run(g, 12);
    g.edges.push([" ", true]);
    for (let i = 0; i < 90 && g.air === 0; i++) g.step();
    run(g, delay - 1);
    g.edges.push([" ", false]);
    g.step();
    expect(g.jump).toBe(delay === 6);
    g.dispose();
  }
});
import { Clock } from "../../src/Clock";
test("30,60,120 Hz yield the same trajectory", () => {
  const positions = [30, 60, 120].map((hz) => {
    const g = flat(),
      clock = new Clock();
    for (let index = 0; index < hz * 3; index++) {
      let count = clock.consume(1 / hz);
      while (count--) {
        if (g.tick === 20) g.edges.push(["w", true]);
        if (g.tick === 120) g.edges.push(["w", false]);
        g.step();
      }
    }
    expect(g.tick).toBe(200);
    expect(clock.dropped).toBe(0);
    const z = g.pos.z;
    g.dispose();
    return z;
  });
  expect(new Set(positions).size).toBe(1);
});
