import {achievements,cosmeticAllowed,cosmeticCategories,cosmeticNames,cosmeticOptions,selectCosmetic,type AdventureData,type RaceRun,type RunResult} from './AdventureProgress';
import './adventure-panel.css';
const format=(t:number|null|undefined)=>t==null?'—':(t/60).toFixed(2)+' s';
function make<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string,text?:string,testId?:string){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;if(testId)n.dataset.testid=testId;return n;}
const set=(n:HTMLElement,s:string)=>{if(n.textContent!==s)n.textContent=s};
interface PanelOptions {lobbyParent:HTMLElement;hudParent:HTMLElement;data:AdventureData;onChange:(data:AdventureData)=>boolean|void;onPreview?:()=>void;onRotate?:(dir:number)=>void}
/** Home closet + competition card, plus a compact noninteractive in-run HUD. */
export function createAdventurePanel({lobbyParent,hudParent,data,onChange,onPreview,onRotate}:PanelOptions){
 let levelId='',rareAvailable=false;
 const lobby=make('section','roll-adv-lobby',undefined,'adventure-lobby');lobby.hidden=true;lobby.setAttribute('aria-label','竞技、收藏与旅行衣橱');
 const row=make('div','roll-adv-card');const heading=make('header','roll-adv-title','✦ 竞速邮路 · 个人成绩');row.append(heading);
 const stats=make('div','roll-adv-stats');
 function stat(title:string,testId:string){const box=make('div','roll-adv-stat');box.append(make('small','',title));const value=make('strong','', '—',testId);box.append(value);stats.append(box);return value;}
 const clean=stat('零失误最佳','challenge-clean'),noItem=stat('无道具最佳','challenge-no-item'),split=stat('最佳影子分段 · 前／后','challenge-splits');row.append(stats);
 const ghostLabel=make('label','roll-adv-toggle');const ghost=make('input','',undefined,'ghost-toggle');ghost.type='checkbox';ghost.checked=data.showGhost;ghostLabel.append(ghost,document.createTextNode('显示个人最佳影子（不碰撞）'));row.append(ghostLabel);
 const ghostHint=make('p','roll-adv-note','完成零失误通关，即可留下本关自己的影子。','ghost-hint');row.append(ghostHint);
 const treasure=make('div','roll-adv-card');treasure.append(make('header','roll-adv-title','✷ 珍藏与隐藏任务'));
 const collection=make('p','roll-adv-collect','', 'collection-count'), mission=make('p','roll-adv-note','', 'mission-count'), task=make('p','roll-adv-note','', 'current-secret-task');treasure.append(collection,mission,task);
 const closet=make('details','roll-adv-closet');const closetTitle=make('summary','roll-adv-title','旅行衣橱 · 解锁纯外观');closet.append(closetTitle);
 const choices=new Map<string,HTMLSelectElement>(), hints=new Map<string,HTMLElement>();
 const layout=make("div","wardrobe-layout"),preview=make("div","wardrobe-preview-area");
 const previewTitle=make("h3","wardrobe-kicker","旅行造型预览 · 实际 3D 模型");
 const previewTarget=make("div","wardrobe-preview",undefined,"wardrobe-preview");previewTarget.id="wardrobePreview";
 const rotate=make("div","wardrobe-rotate");for(const [txt,dir] of [["◀ 向左转",-1],["标准展示",0],["向右转 ▶",1]] as const){const b=make("button","wardrobe-button",txt);b.type="button";b.onclick=()=>onRotate?.(dir);rotate.append(b)}
 preview.append(previewTitle,previewTarget,rotate,make("p","roll-adv-note","纯外观：游戏物理、速度与成绩判定保持一致。选择奶酪色泽时会换回奶酪食物轮。"));
 const searchArea=make("div","wardrobe-options");const summary=make("p","wardrobe-count","", "wardrobe-count");
 const controls=make("div","wardrobe-filters"),search=make("input","wardrobe-search",undefined,"wardrobe-search");search.type="search";search.placeholder="搜索伙伴、衣服、帽子、食物…";search.setAttribute("aria-label","搜索收藏");
 const filter=make("select","wardrobe-filter",undefined,"wardrobe-filter");filter.setAttribute("aria-label","筛选解锁状态");for(const [value,name] of [["all","全部收藏"],["unlocked","已解锁"],["locked","未解锁"]]){const opt=make("option","",name);opt.value=value;filter.append(opt)}controls.append(search,filter);
 const tiles=make("div","wardrobe-tiles",undefined,"wardrobe-tiles");searchArea.append(summary,controls,tiles);layout.append(preview,searchArea);closet.append(layout);
 const grid=make('div','roll-adv-closet-grid');for(const key of cosmeticCategories){
   const label=make('label','roll-adv-choice');label.append(make('span','',cosmeticNames[key]));
   const input=make('select','',undefined,'cosmetic-'+key);input.setAttribute('aria-label',cosmeticNames[key]);
   const hint=make('small','roll-adv-note');label.append(input,hint);grid.append(label);choices.set(key,input);hints.set(key,hint);
   input.addEventListener('change',()=>{if(selectCosmetic(data,key,input.value))persist();refreshCloset();});
 }
 const quick=make("section","wardrobe-quick");quick.append(make("h4","","快速分类选择"),grid);closet.append(quick);
 closet.addEventListener("toggle",()=>onPreview?.());search.oninput=()=>refreshTiles();filter.onchange=()=>refreshTiles();
 function refreshTiles(){const all=achievements(data),query=search.value.trim().toLocaleLowerCase();let unlocked=0,count=0,visible=0;tiles.replaceChildren();
   const icons={species:"✿",food:"◉",scarf:"♢",hat:"✦",bag:"▣",cheese:"◒"};
   for(const key of cosmeticCategories){const section=make("section","wardrobe-category");section.append(make("h4","",cosmeticNames[key]));const group=make("div","wardrobe-category-tiles");for(const op of cosmeticOptions[key]){count++;const allow=all[op.metric]>=op.need;if(allow)unlocked++;
    if(filter.value==="unlocked"&&!allow||filter.value==="locked"&&allow||query&&!(op.name+cosmeticNames[key]+op.condition).toLocaleLowerCase().includes(query))continue;
    visible++;const button=make("button","wardrobe-tile",undefined,"wardrobe-"+key+"-"+op.id);button.type="button";button.disabled=!allow;button.classList.toggle("selected",data.cosmetics[key]===op.id);button.setAttribute("aria-pressed",String(data.cosmetics[key]===op.id));button.title=allow?"试穿此款":op.condition;
    const stamp=make("span","wardrobe-mark",icons[key]);stamp.style.setProperty("--swatch","#"+op.color.toString(16).padStart(6,"0"));button.append(stamp,make("strong","",op.name),make("small","",data.cosmetics[key]===op.id?"✓ 已装备":allow?"试穿":op.condition+"（"+Math.min(all[op.metric],op.need)+"/"+op.need+"）"));
    button.onclick=()=>{if(selectCosmetic(data,key,op.id))persist();refreshCloset()};group.append(button);
   }if(group.childElementCount){section.append(group);tiles.append(section)}}
   set(summary,"已解锁 "+unlocked+" / "+count+" 款 · 显示 "+visible+" 款");if(!visible)tiles.append(make("p","roll-adv-note","没有符合条件的收藏款式。请调整搜索或筛选。"))
 }
 const saved=make('p','roll-adv-save','', 'adventure-save-state');saved.setAttribute('role','status');lobby.append(row,treasure,closet,saved);lobbyParent.append(lobby);
 const hud=make('aside','roll-adv-hud',undefined,'adventure-hud');hud.hidden=true;hud.setAttribute('aria-label','本局竞速与探索进度');
 const runSplit=make('span','', '', 'race-live-splits'),runClean=make('span','roll-adv-pill','零失误', 'race-live-clean'),runItem=make('span','roll-adv-pill','无道具', 'race-live-no-item'),runRare=make('span','roll-adv-pill','珍藏待寻', 'race-live-rare');hud.append(runSplit,runClean,runItem,runRare);hudParent.append(hud);
 const result=make('section','roll-adv-result',undefined,'adventure-result');result.hidden=true;const resultHead=make('strong','','竞速与探索记录'),resultText=make('p','',''),awards=make('p','roll-adv-awards','', 'adventure-rewards');result.append(resultHead,resultText,awards);lobbyParent.append(result);
 function persist(){const ok=onChange(data)!==false;set(saved,ok?'':'浏览器未能保存本次外观设置；本局仍可使用。');}
 ghost.onchange=()=>{data.showGhost=ghost.checked;persist();};
 let closetSignature="";
 function refreshCloset(){const metrics=achievements(data),sig=JSON.stringify([metrics,data.cosmetics]);if(sig===closetSignature){for(const key of cosmeticCategories)choices.get(key)!.value=data.cosmetics[key];return}closetSignature=sig;
 for(const key of cosmeticCategories){const select=choices.get(key)!,hint=hints.get(key)!;select.replaceChildren();
   for(const item of cosmeticOptions[key]){const option=make('option');const allowed=metrics[item.metric]>=item.need;option.value=item.id;option.disabled=!allowed;option.textContent=item.name+(allowed?'':' · 锁定');option.title=allowed?'已解锁':item.condition;select.append(option)}
   select.value=data.cosmetics[key];set(hint,cosmeticOptions[key].filter(x=>metrics[x.metric]<x.need).map(x=>x.name+'：'+x.condition).join('；')||'全部已解锁');
 }refreshTiles()}
 function updateLobby(id:string,hasRare=false){levelId=id;rareAvailable=hasRare;lobby.hidden=false;result.hidden=true;hud.hidden=true;
   const rec=data.levels[id],total=achievements(data);set(clean,format(rec?.cleanBest));set(noItem,format(rec?.noItemBest));set(split,rec?.ghost?format(rec.ghost.checkpointTick)+' ／ '+format(rec.ghost.duration-rec.ghost.checkpointTick):'— ／ —');ghost.checked=data.showGhost;
   set(ghostHint,rec?.ghost?('影子取自本关零失误最佳真实路线 · '+(rec.ghost.itemUses===null?'旧记录未标注道具':rec.ghost.itemUses===0?'无道具 / 纯技巧':'道具辅助 '+rec.ghost.itemUses+' 次')+'；无道具最佳成绩另计。'):rec?.legacyCleanBest||rec?.legacyNoItemBest?'旧钟楼路线的历史成绩已保留（零失误 '+format(rec.legacyCleanBest)+'、无道具 '+format(rec.legacyNoItemBest)+'）；新路线重新计时。':'本关尚无影子，先完成一次零失误通关。旧版成绩不会自动生成影子。');
   set(collection,'珍藏邮票 '+total.rare+' / 6　·　零失误 '+total.clean+' 关　·　无道具 '+total.noItem+' 关');set(mission,'隐藏任务 '+total.mission+' / 6　·　秘印 '+total.secret+' / 1');
   set(task,hasRare?(rec?.secretId?'✓ 本关的秘密邮袋与苔石秘印已发现。':rec?.mission?'✓ 本关秘密邮袋任务已完成。':'秘密邮袋：找到珍藏邮票、本关集齐三枚普通邮戳并成功通关。'): '此关暂无珍藏任务；仍可挑战个人最佳。');
   refreshCloset();
 }
 function updateHud(run:RaceRun,mode:string){
   lobby.hidden=mode!=='READY';if(mode!=='WON')result.hidden=true;hud.hidden=mode!=='PLAYING';
   if(hud.hidden)return;const splits=run.splits;
   set(runSplit,splits.checkpointTick===null?'第 1 段 · '+format(splits.currentSegment):'第 2 段 · '+format(splits.currentSegment)+'  |  ① '+format(splits.checkpointTick));
   set(runClean,run.retries===0?'零失误挑战中':'已重试 '+run.retries+' 次');runClean.dataset.state=run.retries===0?'active':'spent';
   set(runItem,run.itemUses===0?'无道具挑战中':'已用 '+run.itemUses+' 件');runItem.dataset.state=run.itemUses===0?'active':'spent';
   runRare.hidden=!run.rare;set(runRare,run.collectedRare?'✷ 珍藏已拾取':'✷ 珍藏待寻');runRare.dataset.state=run.collectedRare?'active':'waiting';
 }
 function showResult(r:RunResult){lobby.hidden=true;hud.hidden=true;result.hidden=!r.completed;
   if(!r.completed)return;
   set(resultText,[r.clean?'✓ 零失误':'重试后送达',r.noItem?'✓ 无道具':'使用道具',r.rare?'✷ 珍藏邮票':'',r.mission?'✓ 秘密邮袋任务':'',r.secret?'✷ 发现苔石秘印':'',r.newGhost?'新影子记录！':'',r.newNoItem?'新无道具记录！':''].filter(Boolean).join('　')+'\n分段 '+format(r.checkpointTick)+' ／ '+format(r.finishSplit));
   set(awards,r.unlocked.length?'新增外观：'+r.unlocked.join('、'):'');awards.hidden=!r.unlocked.length;
 }
 function dispose(){lobby.remove();hud.remove();result.remove();}
 return {updateLobby,updateHud,showResult,dispose,previewTarget,get wardrobeOpen(){return closet.open},get currentLevel(){return levelId},get hasRare(){return rareAvailable}};
}
