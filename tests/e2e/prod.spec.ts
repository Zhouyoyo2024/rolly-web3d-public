import { test, expect } from "@playwright/test";
for (const url of ["/", "/rolly-demo/"])
  test(url, async ({ page: p }) => {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (r) =>
      r.request().url().startsWith("http://127.0.0.1:4173/")
        ? r.continue()
        : r.abort(),
    );
    await p.goto(url + "?qaClock=manual&low");
    expect(await p.evaluate(() => "__ROLLY_QA__" in window)).toBe(false);
    await p.click("#start");
    await p.keyboard.down("w");
    await expect(p.locator("#speed")).toHaveText(/[1-4]\.\d m/, {
      timeout: 30000,
    });
    await p.keyboard.press("Escape");
    await expect(p.locator("#result")).toHaveText("休息一下");
    await p.keyboard.press("r");
    await expect(p.locator("canvas")).toBeFocused();
    expect(errors).toEqual([]);
  });

// Regression for the parked-render first-frame race found in real production
// benchmarking: retry must publish new physics/HUD before showing it.
 test("V11 retry never exposes the preceding run's HUD", async ({page:p})=>{
  const errors:string[]=[];p.on("pageerror",e=>errors.push(e.message));
  await p.goto("/?low");await p.click("#start");await p.keyboard.down("w");
  await p.waitForFunction(()=>parseFloat(document.querySelector("#speed")!.textContent!)>=3.5);
  await p.keyboard.down("a");await p.waitForFunction(()=>!document.querySelector<HTMLElement>("#menu")!.hidden&&document.querySelector("#result")!.textContent==="转弯失衡");
  await p.keyboard.up("a");await p.keyboard.up("w");
  await p.evaluate(()=>{
    const menu=document.querySelector<HTMLElement>("#menu")!;
    const read=()=>({hidden:menu.hidden,speed:parseFloat(document.querySelector("#speed")!.textContent!),score:document.querySelector("#score")!.textContent!,danger:document.querySelector<HTMLElement>("#guide")!.dataset.danger,turn:document.querySelector("#turnInfo")!.textContent!});
    (window as any).retryTransition=new Promise(resolve=>{const observer=new MutationObserver(()=>{if(menu.hidden){observer.disconnect();const first=read();requestAnimationFrame(()=>resolve({first,frame:read()}))}});observer.observe(menu,{attributes:true,attributeFilter:["hidden"]})});
  });
  await p.click("#start");const r=await p.evaluate(async()=>await (window as any).retryTransition);
  expect(r.first.hidden).toBe(true);expect(r.first.speed).toBe(0);expect(r.first.score).toContain("0/3");expect(r.first.danger).toBe("no");expect(r.first.turn).toContain("直行");
  expect(r.frame.speed).toBe(0);expect(r.frame.score).toContain("0/3");
  await p.keyboard.down("w");await p.waitForFunction(()=>parseFloat(document.querySelector("#speed")!.textContent!)>=.6);await p.keyboard.up("w");expect(errors).toEqual([]);
 });
