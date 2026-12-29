import {isSpeciesId,type SpeciesId} from "./AnimalArt";
import {itemDefs} from "./Items";
import {readAdventure,saveAdventure,blankAdventure,RaceRun,type GhostFrame} from "./AdventureProgress";
import {GhostRider} from "./Ghost";
import {createAdventurePanel} from "./AdventurePanel";
import {liftFraction} from "./Adventure";
import type {FallStyle} from "./FallChoreo";
import {gait} from "./Pose";
import {fallMotion,fallDuration} from "./Fall";
import "./style.css";
import { Clock } from "./Clock";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import { rider } from "./Art";
import { Game } from "./Game";
import { world } from "./World";
import {chapters, readPass,blank,record,unlocked,storageKey,gateLift,switchbackX} from "./Campaign";
import { clamp, C } from "./Config";
import {atlasCovers} from "./AtlasCovers";
import {themes,themeFor,themeStage,themeTotal,surfaceLabel,icePathX,sweeperX,surfaceAt} from "./Themes";
const el = (s: string) => document.getElementById(s)!,
  canvas = document.querySelector("canvas")!,
  start = el("start") as HTMLButtonElement;
const chapterCount=String(chapters.length).padStart(2,"0");
const manual =
  import.meta.env.MODE === "qa" &&
  new URLSearchParams(location.search).get("qaClock") === "manual";
let init: Promise<void> | undefined;
async function boot() {
  start.disabled = true;
  try {
    await (init ??= R.init());
    setup();
  } catch (e) {
    console.error(e);
    init = undefined;
    el("detail").textContent = "加载失败，请检查 WebGL 2 支持";
    start.textContent = "重新加载";
    start.disabled = false;
    start.onclick = boot;
  }
}
function setup() {
  let frameQueued=false;function wakeFrame(){if(!frameQueued){frameQueued=true;requestAnimationFrame(frame)}}
  const renderer = new T.WebGLRenderer({
      canvas,
      antialias: !location.search.includes("low"),
    }),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(45, 1, 0.04, 110);
  type Quality="auto"|"fine"|"fast";
  const query=new URLSearchParams(location.search);let quality:Quality=query.has("low")?"fast":query.has("high")?"fine":"auto";let richDpr=Math.min(devicePixelRatio,1.75);
  renderer.shadowMap.enabled = quality!=="fast";
  const qualityText=()=>{const b=el("quality");b.textContent="画质 · "+(quality==="auto"?"自动":quality==="fine"?"精细":"流畅");b.title=quality==="auto"?"自动保留材质并适应帧率；点击切换流畅":quality==="fast"?"流畅画质；点击切换精细":"精细材质与高清轮廓；点击恢复自动";b.setAttribute("aria-label",b.textContent+"，点击切换")};qualityText();
  renderer.shadowMap.type = T.PCFShadowMap;
  // Shadow maps are unchanged for camera-only motion in a frozen scene.
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  renderer.toneMapping=renderer.shadowMap.enabled?T.ACESFilmicToneMapping:T.NoToneMapping;renderer.toneMappingExposure=1.14;
  let passport=blank(); try{passport=readPass(localStorage)}catch{}
  let records=blankAdventure();try{records=readAdventure(localStorage,chapters.map(L=>L.id),chapters.filter((_,i)=>passport.best[i]!==null).map(L=>L.id),Object.fromEntries(chapters.map(L=>[L.id,L.adventure?.rares[0]])),Object.fromEntries(chapters.map(L=>[L.id,L.adventure?.secret])))}catch{}
  const ghost=new GhostRider(scene);
  function persistAdventure(){try{return saveAdventure(localStorage,records)}catch{return false}}
  let idx=unlocked(passport), L=chapters[idx],paint=world(scene,L,!renderer.shadowMap.enabled);
  let paintLow=!renderer.shadowMap.enabled,shadowDirty=true;
  const worlds=new Map<boolean,ReturnType<typeof world>>([[paintLow,paint]]);
  function selectPaint(low:boolean,newChapter=false){
    if(newChapter){for(const entry of worlds.values())entry.dispose();worlds.clear()}
    else if(low!==paintLow)paint.deactivate();else return;
    let next=worlds.get(low);if(next)next.activate();else{next=world(scene,L,low);worlds.set(low,next)}
    paint=next;paintLow=low;shadowDirty=true;
  }
  const qaFixedScale=import.meta.env.MODE==="qa"?Number(query.get("qaFixedScale")):0;
  let lowDpr=qaFixedScale>0?qaFixedScale:.58,slowFrames=0,fastFrames=0,lastAdaptiveResize=performance.now();
  const avatars=new Map<string,{node:T.Group,pose:ReturnType<typeof rider>}>();let activeAvatar:T.Group|null=null;
  function chooseAvatar(low:boolean){const species:SpeciesId=isSpeciesId(records.cosmetics.species)?records.cosmetics.species:"mouse",key=species+":"+low;if(!avatars.has(key)){const node=new T.Group();avatars.set(key,{node,pose:rider(node,low,species)})}
   const avatar=avatars.get(key)!;if(activeAvatar!==avatar.node){if(activeAvatar)scene.remove(activeAvatar);scene.add(avatar.node);activeAvatar=avatar.node}
   avatar.pose.applyCosmetics(records.cosmetics);shadowDirty=true;return avatar.pose
  }
  let pose=chooseAvatar(!renderer.shadowMap.enabled);const follow=new T.Vector3(),to=new T.Vector3(),lastcam=new T.Vector3();let snapCam=true,camHeading=0,lastView="",cameraDirty=true,terminalFrames=0,viewSettling=false,cameraOcclusion=1,cameraScenic=1;
  const target=new T.Vector3(),offset=new T.Vector3(),scratchP=new T.Vector3(),renderSize=new T.Vector2();
  let displayBest="", storageOK=true; function persist(){try{localStorage.setItem(storageKey,JSON.stringify(passport))}catch{storageOK=false}}

  const clock = new Clock();
  let joints: ReturnType<typeof pose>;
  let g = new Game(L.boxes,0,0,L),
    last = performance.now(),
    drag = false,
    orbit = 0,
    pitch = 0,
    zoom = 5.3,
    shownOrbit=0,shownPitch=0,shownZoom=5.3,
    freeView=false,dragPointer=-1,dragX=0,dragY=0,
    frames = 0,
    drawTime = 0;
  let shadowGame:Game|null=null,shadowMode="",shadowTime=-1,shadowTick=-1,shadowUpdates=0,shadowReuses=0;
  function invalidate(){cameraDirty=true;if(!frameQueued&&(g.mode==="PAUSED"||g.mode==="FAILED"))last=performance.now();wakeFrame()}
  g.mode = "READY";
  const raceFrame=():GhostFrame=>{const p=g.pos;return {tick:g.tick,x:p.x,y:p.y,z:p.z,yaw:g.yaw,roll:g.roll,lean:g.lean,face:g.face}};
  let race=new RaceRun(records,L.id,L.adventure?.rares[0],L.adventure?.secret);
  let ghostVisible=false;
  function observeRace(){race.observe(raceFrame(),{checkpoint:g.checkpoint,normalStamps:g.collected.size,itemUses:g.itemUses,retries:g.retries,won:g.mode==="WON",rareIds:[...g.adventure.rares],secretIds:[...g.adventure.secrets]})}
  function newRace(){race=new RaceRun(records,L.id,L.adventure?.rares[0],L.adventure?.secret);ghost.setTrack(records.levels[L.id]?.ghost);observeRace()}
  newRace();
  let wardrobeYaw=0;
  const advPanel=createAdventurePanel({lobbyParent:el("menu"),hudParent:document.body,data:records,onChange:()=>{pose=chooseAvatar(!renderer.shadowMap.enabled);invalidate();return persistAdventure()},onPreview:()=>syncReadyCanvas(),onRotate:dir=>{wardrobeYaw=dir===0?0:wardrobeYaw+dir*Math.PI/4;invalidate()}});
  const progressToggle=el("adventureToggle") as HTMLButtonElement;
  let panelOpen=false;
  function togglePanel(){panelOpen=!panelOpen;progressToggle.setAttribute("aria-expanded",String(panelOpen));progressToggle.textContent=panelOpen?"收起竞速与衣橱":"竞速 · 珍藏 · 衣橱";document.body.classList.toggle("adventure-open",panelOpen);syncReadyCanvas();if(panelOpen)document.querySelector(".roll-adv-lobby")?.scrollIntoView({block:"nearest",behavior:"smooth"})}
  progressToggle.onclick=togglePanel;
  function itemHud(){
    const active=g.items.active,held=g.items.held,playing=g.mode==="PLAYING",has=!!L.adventure;
    el("itemHud").hidden=!playing||!has;const spec=L.adventure;el("adventureStatus").hidden=!playing||!(spec?.belts||spec?.decks||spec?.parcels||spec?.branch);
    if(!playing||!has)return;
    setText(el("itemSlot"),held?itemDefs[held].name:"道具槽 · 空");
    setText(el("itemEffect"),active?itemDefs[active.kind].name+" "+(active.remainingTicks/60).toFixed(1)+"s":"拾取道具箱 · E 使用");
    const use=el("useItem") as HTMLButtonElement;use.disabled=!held||!!active;use.title=held?itemDefs[held].hint:"先拾取道具箱";
    const a=g.adventure,deck=a.supportDeck,belt=a.beltSpeed,parcel=a.parcel;
    const message=L.id==="sorting"?(parcel?"携带 "+L.adventure!.parcels!.find(p=>p.id===parcel)?.name:"邮包交付 "+a.delivered.size+"/2 · 寻找下一件"):L.id==="gearlift"?"升降台 · "+(liftFraction(g.tick)<.08?"低位":liftFraction(g.tick)>.92?"高位":"移动中"):belt>0?"顺向输送带 · 助推":belt<0?"逆向输送带 · 抵抗":deck?"动态桥面 · 保持平衡":a.route==="safe"?"青木长路":a.route==="shortcut"?"断崖捷径":L.tip;
    setText(el("adventureStatus"),message)
  }
  // Published game has exactly one selected, natural bracing animation.
  // Alternative replay is strictly a development/QA facility.
  const style:FallStyle=import.meta.env.MODE==="qa"&&(query.get("fall")==="classic"||query.get("fall")==="roll")?query.get("fall") as FallStyle:"brace";
  g.fallStyle=style;
  const down = new Set<string>(),
    map: Record<string, string> = {
      KeyW: "w",
      KeyA: "a",
      KeyS: "s",
      KeyD: "d",
      KeyE: "e",
      ArrowUp: "w",
      ArrowDown: "s",
      ArrowLeft: "a",
      ArrowRight: "d",
      Space: " ",
    };
  const wardrobeReady=()=>g.mode==="READY"&&panelOpen&&advPanel.wardrobeOpen;
  function syncReadyCanvas(){const ready=g.mode==="READY",dest=ready?(wardrobeReady()?advPanel.previewTarget:el("previewFrame")):document.body;
   document.body.classList.toggle("wardrobe-preview-active",wardrobeReady());const changed=canvas.parentElement!==dest;if(changed){dest.prepend(canvas);resize()}invalidate();return changed;
  }
  function resize() {
    const ready=g.mode==="READY";
    const dpr=renderer.shadowMap.enabled ? (quality==="fine"?Math.min(devicePixelRatio,2):richDpr) : ready?Math.max(lowDpr,Math.min(.9,devicePixelRatio)):lowDpr;
    const w=ready?Math.max(1,(canvas.parentElement??el("previewFrame")).clientWidth):innerWidth,h=ready?Math.max(1,(canvas.parentElement??el("previewFrame")).clientHeight):innerHeight;
    // Three.setPixelRatio already re-allocates the current drawing buffer.
    // Do not immediately allocate that exact same buffer a second time.
    renderer.getSize(renderSize);
    if(renderer.getPixelRatio()!==dpr)renderer.setPixelRatio(dpr);
    if(renderSize.x!==w||renderSize.y!==h)renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.clearViewOffset();cam.updateProjectionMatrix();lastView="";invalidate();
  }
  const previewResize=new ResizeObserver(()=>{if(g.mode==="READY")resize()});previewResize.observe(el("previewFrame"));previewResize.observe(advPanel.previewTarget);
  window.onresize = resize;
  function cameraLabel(){
    const b=el("cameraMode"),hint=el("cameraHint");
    b.textContent=freeView?"↻ 自由视角 · 回正":"⊙ 正后视角";
    b.setAttribute("aria-pressed",String(freeView));b.title=freeView?"点击或 C，平滑回到角色正后方":"拖动画面（左键或右键）自由环视，滚轮缩放，点击或 C 回正";
    hint.hidden=g.mode!=="PLAYING";hint.textContent=freeView?"自由环视 · 拖动调整 · C 回正":"拖动画面环视 · 滚轮缩放 · C 回正";
  }
  function resetView(hard=false){drag=false;dragPointer=-1;orbit=pitch=0;zoom=5.3;freeView=false;invalidate();terminalFrames=0;
    if(hard){shownOrbit=shownPitch=0;shownZoom=zoom;}else shownOrbit=Math.atan2(Math.sin(shownOrbit),Math.cos(shownOrbit));cameraLabel();
  }
  function ui() {
    start.dataset.testid =
      g.mode === "READY"
        ? "start-button"
        : g.mode === "PAUSED"
          ? "resume-button"
          : "retry-button";
    const play = g.mode === "PLAYING",
      ready = g.mode === "READY",
      win = g.mode === "WON",
      pause = g.mode === "PAUSED",falling=g.mode==="FAILING",quick=falling&&!!g.failure?.quick;
    document.body.classList.toggle("atlas-mode",ready);
    el("atlasHeader").hidden=!ready;el("previewFrame").hidden=!ready;
    const changedViewport=syncReadyCanvas();
    el("menu").hidden = play || falling&&!quick;
    el("menu").className = ready ? "atlas" : win ? "panel won" : g.mode==="FAILED"||quick?"panel settled":"panel";
    const lastChapter=idx===chapters.length-1,theme=themeFor(idx),themeComplete=idx===theme.last,completed=passport.best.filter(v=>v!==null).length;
    document.body.dataset.theme=theme.id;
    el("themeSummary").hidden=!ready;el("themeSummary").textContent="主题 "+(themes.indexOf(theme)+1)+"/"+themes.length+" · 阶段 "+themeStage(idx)+"/"+themeTotal(theme)+"  |  已通过 "+completed+"/"+chapters.length+"  |  难度 "+L.difficulty+"/6";
    el("intro").hidden=el("controls").hidden=!ready;el("cameraMode").hidden=!(play||pause);cameraLabel();if(changedViewport)resize();
    const totalStars=passport.stars.reduce((a,b)=>a+b,0),doneThemes=themes.filter(t=>passport.best.slice(t.first,t.last+1).every(v=>v!==null)).length;
    el("atlasPassed").innerHTML=completed+"<small>/"+chapters.length+"</small>";el("atlasStars").innerHTML=totalStars+"<small>/"+chapters.length*3+"</small>";el("atlasThemes").innerHTML=doneThemes+"<small>/"+themes.length+"</small>";
    const next=unlocked(passport),cont=el("continueTrip") as HTMLButtonElement;cont.disabled=false;cont.textContent=completed===chapters.length?"重游旅程 →":"继续旅程 · "+chapters[next].mark+" →";cont.title=completed===chapters.length?"重新选择第一站":"从 "+chapters[next].name+" 开始";
    el("previewMark").textContent=theme.name+" · "+L.mark;el("panelCode").textContent=ready?"邮站 "+L.mark+" / "+chapterCount:"邮路日志";
    el("hud").hidden=!(play||falling&&!quick);el("touch").hidden=el("pause").hidden=!play;
    el("reset").hidden=!pause;el("home").hidden=ready||play||g.mode==="FAILING";
    el("replay").hidden=!win||lastChapter;
    el("chapterline").textContent=theme.name+" · 阶段 "+themeStage(idx)+"/"+themeTotal(theme)+"  /  "+chapterCount+"  ·  "+L.en;
    el("result").textContent=ready?L.name:win?(lastChapter?"十八封邮函，全部送达！":themeComplete?"主题完成 · "+theme.name:"阶段完成 · "+L.name):pause?"休息一下":g.reason;
    const n=g.collected.size, stars=1+Number(n===3)+Number(g.retries===0 && g.tick/60<=L.par);
    el("detail").textContent=ready?(L.line+" "+L.tip+(passport.best[idx]?(L.id==="turntable"?"　护照历史通关（含原路线） ":"　个人最佳 ")+passport.best[idx]!.toFixed(1)+" s":"")):win?
      ("★".repeat(stars)+"☆".repeat(3-stars)+"　"+(g.tick/60).toFixed(1)+" s　邮票 "+n+"/3　重试 "+g.retries+" 次。"+(lastChapter?"护照 "+passport.stars.reduce((a,b)=>a+b,0)+"/"+chapters.length*3+" 星，回路线册可重玩任一章。":themeComplete?"解锁新主题："+themeFor(idx+1).name+" · "+chapters[idx+1].name:"下一阶段："+chapters[idx+1].name)+" "+displayBest+(storageOK?"":"　当前浏览器不允许保存进度。")):pause?"P 继续　 R 回检查点　 拖动环视 · 滚轮缩放 · C 回正":g.reason==="撞上潮汐闸"||g.reason==="撞上福灯门"||g.reason==="闯过课间红灯"||g.reason==="滑过冰雪停车线"?("在黄线前提前制动，等横杆抬高、信号变绿。"+(theme.id==="winter"?" 冰路刹停需要更长距离。":"")):g.reason==="校园慢行区超速"?"提前松W，校园限速区保持2.6m/s以下，短按W控制速度。":g.reason==="撞上滚动练习球"?"看球的走向，停候或绕开橙色标线。":g.reason==="撞上滚动齿轮"?"观察齿轮横向滚动，减速停候，等中央形成空档再过。":g.reason==="转弯失衡"?"短按方向、松舵回正，必要时按 S 减速。":g.reason==="掉下平台"?"已经离开可落脚路线。现在按 R 或点击重试。":L.tip;
    el("stamps").hidden=!ready;el("stamps").replaceChildren();
    if(ready){
      const list=el("stamps"),limit=unlocked(passport);
      for(const group of themes){
        const row=document.createElement("section"),locked=group.first>limit,done=passport.best.slice(group.first,group.last+1).filter(v=>v!==null).length;
        row.className="theme-group"+(locked?" locked":"")+(group.id===theme.id?" current":"");row.style.setProperty("--theme-color",group.color);row.dataset.theme=group.id;row.setAttribute("aria-label",group.name+(locked?" 未解锁":" 已解锁"));
        const cover=document.createElement("div");cover.className="theme-cover";if(atlasCovers[group.id])cover.style.backgroundImage='url("'+atlasCovers[group.id]+'")';
        const chapterNo=document.createElement("span");chapterNo.className="theme-number";chapterNo.textContent=String(themes.indexOf(group)+1).padStart(2,"0");cover.append(chapterNo);
        const tag=document.createElement("span");tag.className="theme-tag";tag.textContent=locked?"未解锁":done===themeTotal(group)?"✓ 已完成":group.id===theme.id?"当前主题":"已开放";cover.append(tag);row.append(cover);
        const title=document.createElement("div");title.className="theme-heading";
        const heading=document.createElement("strong");heading.textContent=group.name;
        const count=document.createElement("span");count.textContent=done+"/"+themeTotal(group)+" 站";
        title.append(heading,count);row.append(title);
        const intro=document.createElement("p");intro.className="theme-note";intro.textContent=locked?"完成 "+chapters[group.first-1].name+" 解锁":group.summary;row.append(intro);
        const stages=document.createElement("div");stages.className="theme-stages";
        for(let j=group.first;j<=group.last;j++){const c=chapters[j],btn=document.createElement("button");btn.className="stamp"+(j===idx?" active":"")+(passport.best[j]!==null?" done":"");btn.disabled=j>limit;btn.dataset.chapter=String(j+1);btn.setAttribute("aria-label",c.name+(btn.disabled?" 未解锁，先完成 "+chapters[j-1].name:" 可选择"));btn.setAttribute("aria-pressed",String(j===idx));btn.title=c.name+(btn.disabled?" · 先完成 "+chapters[j-1].name:"");
          const num=document.createElement("i");num.className="stamp-num";num.textContent=c.mark;
          const name=document.createElement("strong");name.textContent=c.name;
          const state=document.createElement("span");state.textContent=btn.disabled?"锁":passport.stars[j]?"★".repeat(passport.stars[j]):"→";btn.append(num,name,state);btn.onclick=()=>{select(j);if(innerWidth<=570)el("selected").scrollIntoView({block:"start",behavior:"auto"})};stages.append(btn)}
        row.append(stages);list.append(row);
      }

    }
    progressToggle.hidden=!ready;advPanel.updateHud(race,g.mode);if(ready)advPanel.updateLobby(L.id,!!L.adventure?.rares.length);itemHud();
    el("routeTitle").textContent=theme.name+" · "+themeStage(idx)+"/"+themeTotal(theme)+"　"+L.name;
    start.textContent=ready?"出发 · "+L.name:pause?"▶ 继续游戏":win?(lastChapter?"翻开路线册":themeComplete?"启程 · "+themeFor(idx+1).name:"下一阶段 · "+chapters[idx+1].name):g.checkpoint?"从检查点重试":"重新挑战";
    start.disabled = false;
  }
  function change(mode: string,resetCamera=false) {
    down.clear();
    g.clear();
    g.mode = mode;
    // Physics-to-animation transition must keep the last camera and substep clock.
    const fallTransition=mode==="FAILING"||mode==="FAILED";
    if(!fallTransition){clock.remainder=0;last=performance.now();if(resetCamera||mode==="READY"){snapCam=true;resetView(true);}}
    invalidate();terminalFrames=0;
    let result:ReturnType<typeof race.finish>|undefined;
    if(mode==="WON"){const old=passport.best[idx],sec=g.tick/60;const stars=1+Number(g.collected.size===3)+Number(g.retries===0&&sec<=L.par);record(passport,idx,sec,stars);persist();displayBest=L.id!=="turntable"&&(old===null||sec<old)?"新纪录！":"";result=race.finish(raceFrame(),g.collected.size,passport.best[idx]!==null);persistAdventure()}
    if(!fallTransition)drag=false;
    // An asynchronous render wake can follow the DOM transition by one or
    // more callbacks. Publish the actual new run/restore HUD *before* revealing
    // it so retry never shows an old speed, stamps or item/danger state.
    if(mode==="PLAYING"){
      const skidDanger=g.skidWarning,schoolDanger=g.speedViolation>6,danger=g.warning||skidDanger||schoolDanger;
      hud.guide.dataset.danger=danger?"yes":"no";hud.balance.dataset.danger=danger?"yes":"no";
      updateGameHud(g.pos,true,danger,skidDanger,schoolDanger);
    }
    ui();if(result)advPanel.showResult(result);
    if (mode === "PLAYING") canvas.focus();
    else if (mode !== "FAILING"||g.failure?.quick) start.focus({preventScroll:true});
    if (manual && mode!=="FAILING" && mode!=="FAILED") draw(0);
  }
  function reset(full: boolean) {
    const old = g,
      save = !full && old.checkpoint;
    g = new Game(L.boxes, save ? L.save+0.8 : 0,0,L,save?L.spawnX:0);
    if (!full) {
      g.tick = old.tick;
      g.retries = old.retries + 1;
      g.checkpoint = save;
      g.itemUses=old.itemUses;
      if(save){g.collected=new Set(old.collected);g.restoreCheckpoint(old)}
      race.retry(raceFrame(),save);
    }
    old.dispose();g.fallStyle=style;g.visualRestartAt=g.tick;if(full)newRace();else observeRace();
    change("PLAYING",true);
  }
  function pause() {
    if (g.mode === "PLAYING") change("PAUSED");
  }
  function select(j:number,play=false){if(j<0||j>unlocked(passport))return;const different=idx!==j;g.dispose();idx=j;L=chapters[j];if(different)selectPaint(!renderer.shadowMap.enabled,true);g=new Game(L.boxes,0,0,L);g.fallStyle=style;newRace();change(play?"PLAYING":"READY",true);}
  start.onclick=()=>{if(g.mode==="WON"){if(idx<chapters.length-1)select(idx+1,true);else select(0);return}if(["READY","PAUSED"].includes(g.mode))change("PLAYING",g.mode==="READY");else reset(false)};
  el("home").onclick=()=>select(idx);el("replay").onclick=()=>select(idx,true);
  el("continueTrip").onclick=()=>{if(g.mode==="READY")select(passport.best.every(v=>v!==null)?0:unlocked(passport),true)};
  el("cameraMode").onpointerdown=e=>e.preventDefault();el("cameraMode").onclick=()=>{resetView();if(g.mode==="PLAYING")canvas.focus({preventScroll:true});if(manual)draw(1/60);};
  // Clicking a setting must not blur the canvas and pause an active run.

  for(const button of document.querySelectorAll<HTMLButtonElement>("[data-key]")){const code=button.dataset.key!;const release=(e:PointerEvent)=>{e.preventDefault();g.edges.push([code,false])};button.onpointerdown=e=>{e.preventDefault();if(g.mode!=="PLAYING")return;button.setPointerCapture(e.pointerId);g.edges.push([code,true])};button.onpointerup=release;button.onpointercancel=release;button.onlostpointercapture=()=>{if(g.mode==="PLAYING")g.edges.push([code,false])}}
  const itemButton=el("useItem") as HTMLButtonElement;itemButton.onpointerdown=e=>e.preventDefault();itemButton.onclick=()=>{if(g.mode==="PLAYING"){g.edges.push(["e",true],["e",false]);canvas.focus({preventScroll:true})}};
  el("pause").onpointerdown = (e) => e.preventDefault();
  el("pause").onclick = pause;
  el("reset").onclick = () => reset(true);
  el("quality").onpointerdown = (e) => e.preventDefault();
  el("quality").onclick = () => {
    quality=quality==="auto"?"fast":quality==="fast"?"fine":"auto";richDpr=Math.min(devicePixelRatio,1.75);renderer.shadowMap.enabled=quality!=="fast";
    selectPaint(!renderer.shadowMap.enabled);pose=chooseAvatar(!renderer.shadowMap.enabled);invalidate();terminalFrames=0;lowDpr=.58;slowFrames=fastFrames=0;lastAdaptiveResize=performance.now();renderer.toneMapping=renderer.shadowMap.enabled?T.ACESFilmicToneMapping:T.NoToneMapping;
    qualityText();
    resize();
  };
  window.onblur = canvas.onblur = pause;
  document.onvisibilitychange = () => {
    if (document.hidden) pause();
    last = performance.now();if(!document.hidden)invalidate();
  };
  window.onkeydown = window.onkeyup = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.repeat) return;
    const k = e.code,
      on = e.type === "keydown";
    if (on && ["Escape", "KeyP"].includes(k)) {
      if (g.mode === "PAUSED") change("PLAYING");
      else pause();
      return;
    }
    if(on&&k==="KeyC"&&g.mode!=="READY"){e.preventDefault();resetView();if(manual)draw(1/60);return;}
    if (on && k === "KeyR" && g.mode !== "READY") {
      reset(e.shiftKey);
      return;
    }
    if (document.activeElement !== canvas || g.mode !== "PLAYING" || !map[k])
      return;
    e.preventDefault();
    const active = () => [...down].some((c) => map[c] === map[k]),
      prev = active();
    if (on) down.add(k);
    else down.delete(k);
    if (prev !== active()) g.edges.push([map[k], on]);
  };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    if(g.mode==="READY"||drag||![0,2].includes(e.button))return;
    e.preventDefault();if(g.mode==="PLAYING")canvas.focus({preventScroll:true});
    drag=true;dragPointer=e.pointerId;dragX=e.clientX;dragY=e.clientY;invalidate();terminalFrames=0;canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if(!drag||e.pointerId!==dragPointer)return;
    const dx=e.clientX-dragX,dy=e.clientY-dragY;dragX=e.clientX;dragY=e.clientY;
    if(Math.abs(dx)+Math.abs(dy)===0)return;
    orbit+=dx*.008;
    // Keep the desired angle continuous even when repeatedly orbiting.
    pitch=Math.max(-.36,Math.min(.65,pitch+dy*.006));if(!freeView){freeView=true;cameraLabel();}invalidate();terminalFrames=0;
  };
  const stopDrag=(e:PointerEvent)=>{if(e.pointerId===dragPointer){drag=false;dragPointer=-1;invalidate();terminalFrames=0;}};
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=stopDrag;
  canvas.onwheel = e => {
    if(g.mode==="READY")return;e.preventDefault();
    zoom=Math.max(3.3,Math.min(7.7,zoom+e.deltaY*.0035));if(!freeView){freeView=true;cameraLabel();}invalidate();terminalFrames=0;
  };
  function advance(n: number) {
    for (let i = 0; i < n; i++) {
      const old = g.mode;
      g.step();
      if(old==="PLAYING")observeRace();
      if (old !== g.mode) change(g.mode);
    }
  }
  let hudTime=-100,lastDanger="",hudEpoch="",lastAtlasRender=-1000;
  const hud={progress:el("progress"),score:el("score"),surface:el("surfaceInfo"),speed:el("speed"),balance:el("balance") as HTMLMeterElement,power:el("power") as HTMLMeterElement,guide:el("guide"),turn:el("turnInfo")};
  const setText=(o:HTMLElement,v:string)=>{if(o.textContent!==v)o.textContent=v};
  hud.guide.dataset.testid="hud-action";
  function draw(dt: number) {
    frames++;
    const skidDanger=g.skidWarning&&g.mode==="PLAYING",schoolDanger=g.speedViolation>6&&g.mode==="PLAYING";
    const danger=(g.warning||skidDanger||schoolDanger) && g.mode==="PLAYING",warnKey=g.mode+":"+danger+":"+skidDanger+":"+schoolDanger;
    const immediate=warnKey!==lastDanger;lastDanger=warnKey;
    // Critical feedback is updated before rig, scene and GPU work, not behind the 15Hz general HUD.
    if(immediate){hud.guide.dataset.danger=danger?"yes":"no";hud.balance.dataset.danger=danger?"yes":"no";if(danger)setText(hud.guide,skidDanger?"冰面打滑！松W与方向，轻按S恢复":schoolDanger?"校园限速2.6 · 立即减速":"危险！松开转向，减速");else if(g.mode==="FAILING")setText(hud.guide,"稳住 · 正在缓冲");}
    if(g.mode==="PLAYING"||g.mode==="FAILING")setText(hud.turn,g.mode==="FAILING"?"缓冲":g.spinning?"滑转":g.turn>.08?"左转 ↶":g.turn<-.08?"右转 ↷":"直行 ↑");
    if (["READY", "PLAYING", "WON", "FAILING"].includes(g.mode)) drawTime += dt;
    const alpha=manual||!["PLAYING","FAILING"].includes(g.mode)?1:Math.max(0,Math.min(1,clock.remainder));
    const fal=g.failure?fallMotion(g.failure,Math.min(fallDuration(g.failure),g.age+(g.mode==="FAILING"?alpha:0))):null;
    const p=scratchP.copy(g.previous).lerp(g.pos,alpha),ready=g.mode==="READY";
    if(fal)p.set(fal.wheelX,fal.wheelY,fal.wheelZ);
    const chargeCam=gait(g),yaw=fal?fal.yaw:g.previousYaw+Math.atan2(Math.sin(g.yaw-g.previousYaw),Math.cos(g.yaw-g.previousYaw))*alpha;
    const dtSmooth=manual?Math.min(.1,dt):dt;
    if(snapCam||manual)camHeading=yaw;else camHeading+=Math.atan2(Math.sin(yaw-camHeading),Math.cos(yaw-camHeading))*(1-Math.exp(-dtSmooth*(g.spinning?7.5:13)));
    const reviewView=import.meta.env.MODE==="qa"&&manual?query.get("qaReviewView"):null;
    const rateView=1-Math.exp(-Math.max(0,dtSmooth)*13);
    if(snapCam){shownOrbit=orbit;shownPitch=pitch;shownZoom=zoom;}else{
      shownOrbit+=Math.atan2(Math.sin(orbit-shownOrbit),Math.cos(orbit-shownOrbit))*rateView;
      shownPitch+=(pitch-shownPitch)*rateView;shownZoom+=(zoom-shownZoom)*rateView;
    }
    const a=camHeading+(reviewView==="front"?-2.17:reviewView==="rear"?-1.04:shownOrbit);
    updateGameHud(p,immediate,danger,skidDanger,schoolDanger);
    const ground=g.groundAt(p.x,p.z,p.y+.24,2.75);
    paint.update(g,drawTime,p,ground);
    joints=pose(g,drawTime,ready,alpha,{motion:chargeCam,fall:fal,ground});
    ghostVisible=ghost.update(g.tick,p,records.showGhost&&g.mode==="PLAYING");
    // Projection and view offset do not need rebuilding every frame.
    const view=ready?(wardrobeReady()?"wardrobe":"ready"):g.mode==="WON"?"won":"play";
    if(view!==lastView){cam.clearViewOffset();cam.fov=ready?45:48;
       if(view==="won")cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.21,0,innerWidth,innerHeight);
       cam.updateProjectionMatrix();lastView=view;}

    if (ready) {
      viewSettling=false;
      // The homepage showcases the actual selected stage. Small mail carrier
      // in the foreground, road and set dressing are the focal point.
      if(wardrobeReady()){const angle=wardrobeYaw+.83;cam.position.set(Math.sin(angle)*4.2,2.47,Math.cos(angle)*4.2);cam.lookAt(0,1.42,0)}
      else{cam.position.set(-6.15,5.7,-7.5);cam.lookAt(.45,.45,8.1)}
    } else {
      target.set(p.x,p.y+.82-.08*chargeCam.grip,p.z);
      if(reviewView){
        // Same view path for all three alternatives. No pose-dependent zoom or
        // framing bias: camera pans with the wheel and a common fall clock.
        const common=fal?Math.min(1,g.age/48):0,pan=common*common*(3-2*common);
        const side=(fal?.sign||Math.sign(g.lean)||1);
        target.x+=side*Math.cos(yaw)*.58*pan;
        target.z-=side*Math.sin(yaw)*.58*pan+.40*pan;
        target.y-=.49*pan;
      }else if(fal){target.x+=(joints.mouse[0]-p.x)*.53*fal.detach;target.y+=(joints.mouse[1]-p.y-.82)*.55*fal.detach;target.z+=(joints.mouse[2]-p.z)*.53*fal.detach;}
      offset.set(
        -Math.sin(a) * (reviewView?4.55:shownZoom),
        (reviewView?1.55:2.82) + shownPitch * 4 - .31*chargeCam.grip,
        -Math.cos(a) * (reviewView?4.55:shownZoom),
      );
      const hit = g.world.castRay(
        new R.Ray(target, offset),
        1,
        true,
        R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        g.wheel,
      );
      const scenic=paint.cameraHit(target,offset);
      const obstacle=Math.min(hit?.timeOfImpact??1,scenic??1);cameraOcclusion=obstacle;cameraScenic=scenic??1;
      if (obstacle<1) offset.multiplyScalar(Math.max(0.12,obstacle-0.045));
      const flight=g.jump?Math.min(.25,Math.max(0,p.y-.72)*.15):0;
      to.copy(target).add(offset);
      const rate=1-Math.exp(-dtSmooth*15);
      if(snapCam||manual){lastcam.copy(to);follow.copy(target);snapCam=false}
      else{lastcam.lerp(to,rate);follow.lerp(target,1-Math.exp(-dtSmooth*19));if(obstacle<1&&lastcam.distanceTo(target)>offset.length())lastcam.sub(target).setLength(offset.length()).add(target)}
      viewSettling=lastcam.distanceToSquared(to)>.00009||follow.distanceToSquared(target)>.00006||Math.abs(Math.atan2(Math.sin(orbit-shownOrbit),Math.cos(orbit-shownOrbit)))>.003||Math.abs(pitch-shownPitch)>.002||Math.abs(zoom-shownZoom)>.012;
      cam.position.copy(lastcam);cam.lookAt(follow.x+.34*Math.sin(a),follow.y+.14+flight,follow.z+.34*Math.cos(a));
    }
    if(renderer.shadowMap.enabled){
      const changed=shadowDirty||shadowGame!==g||shadowMode!==g.mode||shadowTime!==drawTime||shadowTick!==g.tick;
      renderer.shadowMap.needsUpdate=changed;if(changed)shadowUpdates++;else shadowReuses++;
      shadowGame=g;shadowMode=g.mode;shadowTime=drawTime;shadowTick=g.tick;shadowDirty=false;
    }
    renderer.render(scene,cam);cameraDirty=false;
  }
  function updateGameHud(p:{x:number;y:number;z:number},immediate:boolean,danger:boolean,skidDanger:boolean,schoolDanger:boolean){
    if(!manual && !immediate && hudEpoch===g.mode && drawTime-hudTime<1/15)return;hudTime=drawTime;hudEpoch=g.mode;
    if(g.mode==="PLAYING"){advPanel.updateHud(race,g.mode);itemHud()}
    const z = p.z;
    const progress="scaleX("+(Math.max(0,Math.min(1,g.pos.z/L.end))).toFixed(3)+")";
    if(hud.progress.style.transform!==progress)hud.progress.style.transform=progress;
    setText(hud.score,(g.checkpoint?"⚑ 检查点":"⚑ 起点")+"　✦ "+g.collected.size+"/3　"+(g.tick/60).toFixed(1)+" s");
    setText(hud.speed,g.mode==="FAILING"?"— m/s":g.speed.toFixed(1)+" m/s");
    setText(hud.turn,g.mode==="FAILING"?"缓冲":g.spinning?"滑转":g.turn>.08?"左转 ↶":g.turn<-.08?"右转 ↷":"直行 ↑");
    const showSurface=!!(L.surfaces||L.speedZones);if(hud.surface.hidden===showSurface)hud.surface.hidden=!showSurface;if(showSurface){setText(hud.surface,L.speedZones?.some(s=>z>=s.from-3&&z<s.to)?"限速 2.6":surfaceLabel[surfaceAt(L,z)]);const kind=surfaceAt(L,z);if(hud.surface.dataset.kind!==kind)hud.surface.dataset.kind=kind}
    const balance=Math.min(C.fail,Math.round(Math.abs(g.lean)*2)/2),power=Math.round(g.q*50)/50;
    if(hud.balance.value!==balance)hud.balance.value=balance;
    if(hud.power.value!==power)hud.power.value=power;
    let hint=L.tip;
    const j=L.jumps.find(([a,r])=>z<=r+1.2);
    const gateIndex=L.gates.findIndex(v=>z<v+1&&z>v-(L.theme==="winter"?12:7.5));
    if(L.id==="ridge"||L.path==="ice"){const aim=Math.atan2((L.path==="ice"?icePathX(z+3):switchbackX(z+3))-p.x,3),err=Math.atan2(Math.sin(aim-g.yaw),Math.cos(aim-g.yaw));hint=g.speed>(L.path==="ice"?2.3:3.05)?(L.path==="ice"?"冰面松 W · 建议 1.6–2.2 m/s":"弯前松 W · 建议 2.6 m/s"):z<8?"前方即将变窄 · 减速入弯":err>.10?"沿 S 弯轻按 A 向左":err<-.10?"沿 S 弯轻按 D 向右":"回正 · 沿窄桥前进";}
    else if(gateIndex>=0)hint=gateLift(L,g.tick,gateIndex)>.78?"绿灯！保持前进":L.theme==="winter"?"冰门红灯 · 提前松W / 按S滑行制动":L.theme==="spring"?"等福灯亮绿，再穿过灯门":L.theme==="campus"?"铃响绿灯才通行，2.6m/s限速":"观察闸臂，黄线前按 S 制动";
    else if(L.wind&&z>=L.wind[0]&&z<L.wind[1])hint="横风侧移 · 短按 D 修正";
    else if(j){hint=z<j[0]-1.4?"按住 W 沿中央加速":z<j[0]-.55?"看绿带，准备蓄力":"按住空格蓄力，到红带松开"}else if(L.id==="garden")hint=z<16?"向左靠，沿温室左栈道行进":z<32?"宽台回正，向右对准苔桥":"跟随路沿抵达邮站";
    else if(L.id==="harbor"){const i=L.gates.findIndex(v=>z<v+1);hint=i<0?"灯塔在前方，穿过终点门":gateLift(L,g.tick,i)>.78?"绿灯！保持前进":"观察闸臂，黄线前按 S 制动"}
    else hint=g.checkpoint?"保持平衡，穿过终点门！":"穿过绿色检查旗门";
    const zone=L.speedZones?.find(s=>z>=s.from-4&&z<=s.to);
    const ball=L.sweepers?.find(s=>z>=s.z-8&&z<=s.z+1);
    if(zone)hint=g.speed>zone.limit?"前方/当前限速2.6 · 松W先降速":(gateIndex>=0?hint:"校园限速2.6 · 匀速礼让");
    else if(ball)hint=(L.id==="turntable"?"滚动齿轮":"滚动练习球")+" · "+(Math.abs(sweeperX(ball,g.tick))<1.1?"中央有障碍，减速停候":"观察方向，轻按转向避开");
    else if(L.theme==="winter"&&gateIndex<0&&L.path!=="ice"&&surfaceAt(L,z)!=="dry")hint="积雪与冰面 · 轻按转向，预留更长刹车距离";
    if(L.adventure){
      if(L.id==="conveyor")hint=g.adventure.beltSpeed>0?"顺带助推 · 松 W 控速":g.adventure.beltSpeed<0?"逆带阻力 · W 稳定前进":L.tip;
      else if(L.id==="gearlift")hint=z<12?liftFraction(g.tick)<.08?"低位 · 可登台":"升降台未齐平 · 等候":z<20?liftFraction(g.tick)>.92?"高位 · 向前离台":"在台上停稳，等待升高":L.tip;
      else if(L.id==="floatbridge")hint=z>8&&z<34?"浮桥真实摇摆 · 低速居中":L.tip;
      else if(L.id==="waterfall"&&(p.x< -2||g.adventure.route==="safe"))hint="青木长路 · 看路形轻转";
      else if(L.id==="sorting"){const row=L.adventure.parcels?.find(q=>!g.adventure.delivered.has(q.id));hint=row?(g.adventure.parcel===row.id?"携带"+row.name+" · 到同色分拣台":"寻找"+row.name+" · "+(row.x>0?"左侧蓝包":"右侧金包")):"两件邮包均送达 · 前进到终点"}
      else if(L.id==="turntable"&&z<22)hint="转盘承载旋转 · 低速短按方向";
      else if(L.id==="turntable"&&z<42.2)hint="连续 S 弯 · 提前减速、沿路轻转";
      if(g.items.active?.kind==="compass"&&L.adventure.secret&&!g.adventure.secrets.has(L.adventure.secret.id)){const q=L.adventure.secret,dx=q.x-p.x,dz=q.z-z,side=dx*Math.cos(g.yaw)-dz*Math.sin(g.yaw),ahead=dx*Math.sin(g.yaw)+dz*Math.cos(g.yaw),dist=Math.hypot(dx,dz);hint=dist<14?"罗盘 · "+(ahead<0?"后方": "前方")+(Math.abs(side)<.8?"":side>0?"左侧":"右侧")+"传来微弱光芒":"罗盘 · 沿瀑布继续寻找";}
      if(g.items.active?.kind==="spring"&&L.id==="turntable"&&z>53.5)hint="弹簧已武装 · 正常蓄力后松空格，增强下一跳";
    }
    setText(hud.guide,g.mode==="FAILING"?"稳住 · 正在缓冲":skidDanger?"冰面打滑！松W与方向，轻按S恢复":schoolDanger?"校园限速2.6 · 立即减速":danger
      ? "危险！松开转向，减速"
      : g.impact
        ? "撞到了！试试绕开"
        : g.land
          ? "落地缓冲"
          : g.jump
            ? "抱紧啦！"
            : g.air > 6
              ? "离地 · 暂不可蓄力"
              : g.release
                ? "抱紧后起跳"
                : g.face
                  ? (L.theme==="winter"&&surfaceAt(L,z)!=="dry"?"冰雪滑行制动 · 请提前留距离":"转身制动")
                  : g.charge >= 0
                    ? (j && z>j[1]-.75&&z<j[1]+.8&&g.q>.86) || (g.q >= 1 && z < 5)
                      ? "现在松开空格！"
                      : "继续按住　" + Math.round(g.q * 100) + "%"
                    : g.flash
                      ? "⚑ 检查点已保存"
                      : hint);
    }
  const snapshot = () => ({
    items:{held:g.items.held,active:g.items.active,picked:[...g.items.picked],uses:g.itemUses},adventure:g.adventure.view(g.tick),race:race.stats(),ghost:{visible:ghostVisible,position:ghost.node.position.toArray(),enabled:records.showGhost,hasTrack:!!records.levels[L.id]?.ghost},cosmetics:pose.cosmeticState(),
    fallStyle:style,chapter:idx+1,theme:themeFor(idx).id,stage:themeStage(idx),themeUnlock:themes.map(t=>({id:t.id,unlocked:t.first<=unlocked(passport),passed:passport.best.slice(t.first,t.last+1).filter(v=>v!==null).length})),stamps:[...g.collected],unlocked:unlocked(passport)+1,
    tick: g.tick,
    mode: g.mode,
    state: g.state,
    position: { ...g.pos },
    speed: g.speed,velocity:g.velocity,surface:g.surface,skidTicks:g.skidTicks,spinning:g.spinning,skidWarning:g.skidWarning,speedViolation:g.speedViolation,
    lean: g.lean,warning:g.warning,fallAge:g.age,turn:g.turn,
    camera:{position:cam.position.toArray(),target:follow.toArray(),heading:camHeading,orbit,shownOrbit,pitch,zoom,shownPitch,shownZoom,freeView,occlusion:cameraOcclusion,scenicOcclusion:cameraScenic,azimuth:Math.atan2(follow.x-cam.position.x,follow.z-cam.position.z)},
    charge: g.q,
    checkpoint: g.checkpoint,
    spin: g.roll,
    yaw: g.yaw,
    events: structuredClone(g.events),
    joints: structuredClone(joints),visual:{...paint.visualStats(),renderCalls:renderer.info.render.calls,renderTriangles:renderer.info.render.triangles,gpuGeometries:renderer.info.memory.geometries,gpuTextures:renderer.info.memory.textures,shadowUpdates,shadowReuses,activeAvatarNodes:[...avatars.values()].filter(a=>a.node.parent===scene).length,cachedAvatarNodes:avatars.size,contactQueries:g.supportQueries,routeColliders:g.surfaces.size},
    frames,
    dropped: clock.dropped,
  });
  if (import.meta.env.MODE === "qa")
    Object.assign(window, {
      __ROLLY_QA__: {
        getSnapshot: snapshot,
        getEvents: () => structuredClone(g.events),
        getFrameStats: () => ({ frames, renderScale:renderer.getPixelRatio(), ...renderer.info.render }),
        captureAtlas(){if(g.mode!=="READY")throw Error("Select a stage first");renderer.setPixelRatio(1);renderer.setSize(540,320,false);cam.aspect=540/320;cam.updateProjectionMatrix();draw(0);const image=canvas.toDataURL("image/webp",.87);resize();return image},
        ...(manual
          ? {
              stepFixedTicks(n: number) {
                if (!Number.isInteger(n) || n < 1 || n > 600)
                  throw RangeError();
                advance(n);
                draw(n / 60);
                return snapshot();
              },
              captureFixedTicks(n:number){
                if(!Number.isInteger(n)||n<1||n>600)throw RangeError();
                advance(n);draw(n/60);
                return {snapshot:snapshot(),image:canvas.toDataURL("image/jpeg",.94)};
              },
            }
          : {}),
      },
    });
  function frame(now: number) {
    frameQueued=false;
    const safeResize=g.mode==="PLAYING"&&!g.warning&&!g.skidWarning&&Math.abs(g.lean)<29&&g.charge<0&&!g.jump&&!g.land&&Math.abs(g.turn)<.35&&now-lastAdaptiveResize>=750;
    const elapsed = (now - last) / 1000;
    const dt = Math.max(0, Math.min(0.1, elapsed));
    if(!qaFixedScale&&!manual&&!renderer.shadowMap.enabled&&!document.hidden&&safeResize){
      slowFrames=elapsed>1/28?slowFrames+1:Math.max(0,slowFrames-1);fastFrames=elapsed<1/52?fastFrames+1:0;
      if(slowFrames>=7&&lowDpr>.41){lowDpr=Math.max(.40,lowDpr-.09);slowFrames=0;lastAdaptiveResize=now;resize()}
      else if(fastFrames>=180&&lowDpr<.59){lowDpr=Math.min(.60,lowDpr+.05);fastFrames=0;lastAdaptiveResize=now;resize()}
    }
    if(!qaFixedScale&&!manual&&quality==="auto"&&!document.hidden&&safeResize){slowFrames=elapsed>1/26?slowFrames+1:Math.max(0,slowFrames-1);fastFrames=elapsed<1/52?fastFrames+1:0;if(slowFrames>=12&&richDpr>.68){richDpr=Math.max(.68,richDpr-.1);slowFrames=0;lastAdaptiveResize=now;resize()}else if(fastFrames>=220&&richDpr<Math.min(devicePixelRatio,1.75)){richDpr=Math.min(Math.min(devicePixelRatio,1.75),richDpr+.06);fastFrames=0;lastAdaptiveResize=now;resize()}}
    last = now;
    if(document.hidden)return;
    if (
      !manual &&
      !document.hidden &&
      ["PLAYING", "FAILING"].includes(g.mode)
    ) {
      advance(clock.consume(elapsed));
    }
    if(g.mode==="FAILED")terminalFrames++;else terminalFrames=0;
    // A live atlas preview is deliberately capped at 20 fps; the map remains
    // responsive while its postcard moves. Manual test rendering is event-
    // driven rather than starving keyboard/clicks with software GPU work.
    if(g.mode==="READY"){
      if(cameraDirty||(!manual&&now-lastAtlasRender>=50)){draw(Math.min(.10,(now-lastAtlasRender)/1000));lastAtlasRender=now;}
    }else if(!manual){
      // A paused image is immutable after the camera eases to rest. Stop
      // submitting identical GPU frames, but still redraw on orbit/resize.
      if(g.mode==="PAUSED"){if(cameraDirty||viewSettling||drag)draw(dt);}
      else if(g.mode!=="FAILED"||cameraDirty||viewSettling||drag)draw(dt);
    }else if(g.mode==="WON"||(drag&&(cameraDirty||viewSettling)))draw(dt);
    // Park the render loop on an unchanged paused/final frame. Any user
    // camera motion, resize, restart, visibility return or setting wakes it.
    if((!manual&&["READY","PLAYING","FAILING","WON"].includes(g.mode))||viewSettling||cameraDirty||drag||manual&&g.mode==="WON")wakeFrame();
  }
  ui();
  draw(0);
  wakeFrame();
}
boot();


