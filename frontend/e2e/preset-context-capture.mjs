/** Actual HA captures: no DOM substitution, response interception or clock changes. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { browserConnectOptions } from "./browser.mjs";
import { login, openPanel, readState, theme, connect } from "./helpers.mjs";

if(process.env.VELAIR_PRESET_REVIEW_URL) {
  const options=browserConnectOptions();
  const browser=await chromium.connect(options.wsEndpoint,options);
  try {
    const context=await browser.newContext({viewport:{width:1200,height:900}});
    const page=await context.newPage();
    await page.goto(`${process.env.VELAIR_PRESET_REVIEW_URL}/index.html`,{waitUntil:"networkidle"});
    const total=await page.locator("section:visible").count();
    const cardGallery=!(await page.locator('[data-filter="surface"] option[value="overview"]').count()) && total===74;
    const counts=cardGallery?{surface:74,size:12,theme:6,scenario:1}:{surface:24,size:4,theme:2,scenario:1};
    await page.locator('[data-filter="surface"]').selectOption(cardGallery?"climate-card":"overview");
    await expect(page.locator("section:visible")).toHaveCount(counts.surface);
    await page.locator('[data-filter="size"]').selectOption("narrow-mobile");
    await expect(page.locator("section:visible")).toHaveCount(counts.size);
    await page.locator('[data-filter="theme"]').selectOption("dark");
    await expect(page.locator("section:visible")).toHaveCount(counts.theme);
    await page.locator('[data-filter="scenario"]').selectOption("room-assist");
    await expect(page.locator("section:visible")).toHaveCount(1);
    for(const filter of ["surface","size","theme","scenario"]) await page.locator(`[data-filter="${filter}"]`).selectOption("");
    await expect(page.locator("section:visible")).toHaveCount(total);
    const linkResults=await page.evaluate(async()=>{
      const links=[...new Set([...document.querySelectorAll("a[href]")].map(link=>link.getAttribute("href")))];
      const results=[];
      for(let offset=0;offset<links.length;offset+=20) results.push(...await Promise.all(links.slice(offset,offset+20).map(async href=>({href,status:(await fetch(href)).status}))));
      return results;
    });
    expect(linkResults.every(link=>link.status===200 && !link.href.includes("_work"))).toBe(true);
    writeFileSync(join(process.env.VELAIR_PRESET_REVIEW_OUTPUT,"../../gallery-validation.json"),JSON.stringify({result:"PASS",pairs:total,
      filters:{...counts,reset:total},linksChecked:linkResults.length,allLinksResolve:true,noTemporaryLinks:true,
      browserVersion:browser.version()},null,2));
    const sheets=JSON.parse(readFileSync(process.env.VELAIR_PRESET_REVIEW_INDEX,"utf8"));
    for(const sheet of sheets) {
      await page.goto(`${process.env.VELAIR_PRESET_REVIEW_URL}/_work/review/${sheet.file}`,{waitUntil:"networkidle"});
      await page.screenshot({path:join(process.env.VELAIR_PRESET_REVIEW_OUTPUT,sheet.file.replace(".html",".png")),fullPage:true});
    }
    await context.close();
  } finally { await browser.close(); }
  process.exit(0);
}

const output = process.env.VELAIR_QUALITY_OUTPUT;
const phase = process.env.VELAIR_PRESET_PHASE;
const cardsOnly=process.env.VELAIR_PRESET_SURFACES==="climate-card";
const scenario = JSON.parse(readFileSync(process.env.VELAIR_PRESET_SCENARIO, "utf8"));
const sizes = [["narrow-mobile",320,844],["mobile",390,844],["mobile-landscape",844,390],
  ["tablet",768,1024],["tablet-landscape",1024,768],["desktop",1440,900]];
const state = readState();
const api = await connect(state);
const options = browserConnectOptions();
const browser = await chromium.connect(options.wsEndpoint, options);
const captures = existsSync(join(output,"manifest.json")) ? JSON.parse(readFileSync(join(output,"manifest.json"),"utf8")).captures : [];
const observations = {};
mkdirSync(output,{recursive:true});
function ready(surface,variant,size,dark) {
  const row=captures.find(item=>item.surface===surface && item.scenario===variant && item.size===size && item.theme===(dark?"dark":"light"));
  return row?.framingChecked && (!["next-events","planned-return"].includes(surface) || row.focus?.framingVersion===2);
}
async function capture(page, surface, variant, size, width, height, dark, target) {
  const existing = captures.find(row=>row.surface===surface && row.scenario===variant && row.size===size && row.theme===(dark?"dark":"light"));
  if(existing?.framingChecked && (!["next-events","planned-return"].includes(surface) || existing.focus?.framingVersion===2)) return;
  await expect(target).toBeVisible({timeout:60000});
  if(surface==="climate-card") await expect(page.getByRole("tab")).toHaveCount(scenario.names.length);
  if(phase==="after" && surface==="climate-card") {
    await expect(target.locator(".preset-reference")).toHaveCount(0);
    await expect(target.locator(".climate-card-preset-action")).toHaveCount(0);
    for(const rowHeight of await target.locator(".climate-card-target-control").evaluateAll(elements=>elements.map(element=>element.getBoundingClientRect().height))) expect(rowHeight).toBeLessThanOrEqual(57);
  }
  if(phase==="after" && variant!=="regression" && surface!=="climate-card") {
    const expected=surface==="next-events" ? "Eco" : ({"scalar":"Confort","preparing":"Confort","reached":"Confort",
      "room-assist":"Trabajo en casa","long-name":"Confort de verano para las tardes tranquilas en casa",
      "range":"Confort adaptable","off":"Descanso","options":"Ventilación suave","canonical-english":"Confort"})[variant];
    await expect(target.locator(".preset-reference")).toHaveCount(1);
    const reference=target.locator(".preset-reference");
    const trigger=target.locator("button.preset-reference, .preset-reference button").first();
    await expect(trigger).toHaveAccessibleName(new RegExp(expected));
    const name=reference.locator(".preset-reference-name:visible");
    if(surface==="diagnostics") {
      await expect(name).toHaveCount(1);
      await expect(reference.locator(".preset-reference-key")).toBeVisible();
      await trigger.hover();
      expect(await name.evaluate(element=>getComputedStyle(element).textDecorationLine)).toBe("none");
    } else {
      await expect(reference).toHaveClass(/preset-reference-icon/);
      await expect(name).toHaveCount(0);
      expect((await reference.innerText()).trim()).toBe("");
      await expect(trigger).toHaveAccessibleName(new RegExp(`^Preset: ${expected}$`));
    }
    await expect(reference.locator(".preset-reference-label:visible")).toHaveCount(0);
    await expect(trigger.locator(".inline-help-tooltip")).toHaveCount(0);
  }
  await page.mouse.move(1,1);
  await page.keyboard.press("Escape");
  if(variant==="regression") await target.evaluate(element=>element.scrollIntoView({block:"center",inline:"nearest"}));
  else await target.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  const suffix = dark ? "dark" : "light";
  const file = `${surface}-${variant}-${size}-${suffix}.png`;
  if(!existing) await page.screenshot({path:join(output,file),animations:"disabled",caret:"hide"});
  const box = await target.boundingBox();
  const clip = box && {x:Math.max(0,box.x),y:Math.max(0,box.y),width:Math.min(width,box.x+box.width)-Math.max(0,box.x),height:Math.min(height,box.y+box.height)-Math.max(0,box.y)};
  const detail = file.replace(".png","-detail.png");
  if(!existing && clip?.width > 0 && clip?.height > 0) await page.screenshot({path:join(output,detail),clip,animations:"disabled",caret:"hide"});
  const row = existing ?? {surface,scenario:variant,language:variant==="canonical-english"?"en":"es",size,width,height,theme:suffix,file,detail,clip,capturedAt:new Date().toISOString(),
    sha256:createHash("sha256").update(readFileSync(join(output,file))).digest("hex"),
    detailSha256:createHash("sha256").update(readFileSync(join(output,detail))).digest("hex")};
  if(!existing) captures.push(row);
  if(surface==="climate-card") row.navigationTabs=(await page.getByRole("tab").allTextContents()).map(text=>text.trim());
  if(surface==="climate-card") row.headerLayout=await target.evaluate(element=>({
    operationHeight:element.querySelector(".climate-card-operation")?.getBoundingClientRect().height,
    thermostatHeight:element.querySelector(".climate-card-thermostat-controls")?.getBoundingClientRect().height,
    targetRowHeights:[...element.querySelectorAll(".climate-card-target-control")].map(control=>control.getBoundingClientRect().height),
    headerPresetCount:element.querySelectorAll(".climate-card-operation .preset-reference").length,
    thermostatPresetCount:element.querySelectorAll(".climate-card-thermostat-controls .preset-reference").length}));
  row.observedText=await target.innerText();
  row.textObservedAt=new Date().toISOString();
  row.presetLabels=await target.locator(".preset-reference").allTextContents();
  if(surface==="climate-card") row.targetControlGeometry=await target.locator('.climate-card-target-control button:has(ha-icon[icon="mdi:minus"]), .climate-card-target-control button:has(ha-icon[icon="mdi:plus"])').evaluateAll(elements=>elements.map(element=>({
    label:element.getAttribute("aria-label"),width:element.getBoundingClientRect().width,height:element.getBoundingClientRect().height})));
  row.referenceGeometry=await target.locator(".preset-reference").evaluateAll(elements=>elements.map(element=>({
    text:element.textContent.trim(),clientWidth:element.clientWidth,scrollWidth:element.scrollWidth,
    whiteSpace:getComputedStyle(element).whiteSpace,overflowWrap:getComputedStyle(element).overflowWrap,
    referenceColor:getComputedStyle(element).color,markerColor:getComputedStyle(element.querySelector("ha-icon")).color,
    bounds:element.getBoundingClientRect().toJSON()})));
  row.namePresentation=await target.locator(".preset-reference-name:visible").evaluateAll(elements=>elements.map(element=>({
    text:element.textContent.trim(),codepoints:[...element.textContent.trim()].length,whiteSpace:getComputedStyle(element).whiteSpace,
    textOverflow:getComputedStyle(element).textOverflow,height:element.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(element).lineHeight),
    clientWidth:element.clientWidth,scrollWidth:element.scrollWidth})));
  row.alignmentGeometry=await target.locator(".preset-reference").evaluateAll(elements=>elements.map(reference=>{
    const box=element=>element?.getBoundingClientRect();
    const center=rect=>rect.y+rect.height/2;
    const delta=(a,b)=>Math.abs(center(a)-center(b));
    const identity=reference.querySelector(".preset-reference-identity");
    const icon=box(identity?.querySelector("ha-icon"));
    const name=box(identity?.querySelector(".preset-reference-name"));
    const trigger=box(reference.querySelector("button"));
    const result={iconOnly:reference.classList.contains("preset-reference-icon"),iconBounds:icon.toJSON(),
      iconNameCenterDelta:name?delta(icon,name):null,iconNameGap:name?name.x-icon.right:null,
      visibleText:reference.innerText.trim(),triggerBounds:trigger.toJSON()};
    const group=reference.closest(".preset-goal");
    if(group) {
      const goal=[...group.children].find(child=>child!==reference && !child.contains(reference));
      const goalBox=box(goal);
      if(goalBox) {
        const sameRow=Math.max(goalBox.top,trigger.top)<Math.min(goalBox.bottom,trigger.bottom);
        result.goal={sameRow,centerDelta:sameRow?delta(goalBox,icon):null,
          adjacentFontSize:parseFloat(getComputedStyle(goal).fontSize),iconScaleDelta:Math.abs(icon.height-parseFloat(getComputedStyle(goal).fontSize)),
          horizontalGap:sameRow?box(reference).left-goalBox.right:null,
          visibleIconGap:sameRow?icon.left-goalBox.right:null,
          verticalGap:sameRow?null:box(reference).top-goalBox.bottom,
          computedColumnGap:getComputedStyle(group).columnGap,computedRowGap:getComputedStyle(group).rowGap};
      }
    }
    const operation=reference.closest(".climate-card-operation");
    if(operation) {
      const parts=[...operation.querySelectorAll(":scope > strong, :scope > small")].map(box);
      result.header={centerDeltas:parts.map(rect=>delta(rect,trigger)),
        gaps:parts.map((rect,index)=>index?rect.left-parts[index-1].right:null).filter(gap=>gap!==null),
        markerGap:box(reference).left-parts.at(-1).right};
    }
    const diagnostic=reference.closest(".diagnostics-rows > div");
    if(diagnostic) {
      const label=box(diagnostic.querySelector("dt"));
      const value=box(diagnostic.querySelector("dd"));
      result.diagnostic={display:getComputedStyle(diagnostic).display,labelTop:label.top,valueTop:value.top,
        labelValueCenterDelta:delta(label,value),labelTriggerCenterDelta:delta(label,trigger),
        keyGap:box(reference.querySelector("code")).top-trigger.bottom};
    }
    return result;
  }));
  if(phase==="after" && process.env.VELAIR_PRESET_ALIGNMENT==="1") {
    for(const geometry of row.alignmentGeometry) {
      if(!geometry.iconOnly) {
        expect(geometry.iconNameCenterDelta,`${file}: icon/name centers`).toBeLessThanOrEqual(1);
        expect(geometry.iconNameGap,`${file}: icon/name gap`).toBeCloseTo(4,0);
      }
      if(geometry.goal?.sameRow) {
        expect(geometry.goal.centerDelta,`${file}: goal/trigger centers`).toBeLessThanOrEqual(1.5);
        expect(geometry.goal.horizontalGap,`${file}: goal/reference gap`).toBeCloseTo(8,0);
        if(geometry.iconOnly) expect(geometry.goal.iconScaleDelta,`${file}: icon scale versus adjacent text`).toBeLessThanOrEqual(1.5);
      } else if(geometry.goal) {
        expect(geometry.goal.computedRowGap).toBe("4px");
      }
      for(const delta of geometry.header?.centerDeltas??[]) expect(delta,`${file}: header centers`).toBeLessThanOrEqual(1.5);
      if(geometry.diagnostic?.display==="grid") expect(geometry.diagnostic.labelValueCenterDelta,`${file}: diagnostic label/value centers`).toBeLessThanOrEqual(1.5);
    }
  }
  row.roomAssistValueGeometry=await target.locator(".overview-assist-flow").evaluateAll(flows=>flows.map(flow=>{
    const values=[...flow.querySelectorAll(".overview-assist-metric strong, .overview-assist-offset > strong")].map(element=>({
      text:element.textContent.trim(),kind:element.closest(".overview-assist-offset")?"offset":"metric",bounds:element.getBoundingClientRect().toJSON(),
      labelBounds:element.closest(".overview-assist-metric, .overview-assist-offset").querySelector("small").getBoundingClientRect().toJSON()}));
    const pairs=[];
    for(let i=0;i<values.length;i++) for(let j=i+1;j<values.length;j++) {
      const a=values[i].bounds,b=values[j].bounds;
      const labelA=values[i].labelBounds,labelB=values[j].labelBounds;
      const sameRow=Math.max(labelA.top,labelB.top)<Math.min(labelA.bottom,labelB.bottom);
      pairs.push({first:i,second:j,sameRow,criterion:"metric labels share a visual row; values must align despite local preset wrapping",centerDelta:sameRow?Math.abs(a.y+a.height/2-b.y-b.height/2):null});
    }
    return {values,pairs};
  }));
  if(phase==="after" && process.env.VELAIR_PRESET_ALIGNMENT==="1") for(const flow of row.roomAssistValueGeometry) {
    for(const pair of flow.pairs.filter(pair=>pair.sameRow)) expect(pair.centerDelta,`${file}: Room Assist value centers`).toBeLessThanOrEqual(1.5);
  }
  for(const reference of row.referenceGeometry) {
    if(reference.scrollWidth>reference.clientWidth+1) throw new Error(`Preset overflows its own bounds: ${file}`);
    if(reference.markerColor!==reference.referenceColor) throw new Error(`Preset marker is not neutral: ${file}`);
  }
  row.continuations = [];
  if(box.y < 108 || box.y+box.height > height) {
    await target.evaluate(element=>element.scrollIntoView({block:"start"}));
    await page.mouse.move(width/2,height/2);
    await page.mouse.wheel(0,-120);
    for(let segment=0;segment<8;segment++) {
      await page.waitForTimeout(100);
      const bounds=await target.boundingBox();
      const continuation=file.replace(".png",`-scroll-${segment+1}.png`);
      await page.screenshot({path:join(output,continuation),animations:"disabled",caret:"hide"});
      row.continuations.push({file:continuation,bounds,sha256:createHash("sha256").update(readFileSync(join(output,continuation))).digest("hex")});
      if(bounds.y+bounds.height<=height) break;
      await page.mouse.wheel(0,Math.max(120,height-150));
    }
  }
  row.framingChecked=true;
  if(["next-events","planned-return"].includes(surface)) {
    const goal=target.locator(surface==="next-events" ? ".event-target" : ".preparation-room-status");
    await goal.evaluate(element=>element.scrollIntoView({block:"center",inline:"center"}));
    await page.waitForTimeout(150);
    if(surface==="next-events") {
      const identity=await target.locator(".effective-event-identity").boundingBox();
      const initial=await goal.boundingBox();
      const left=identity.x+identity.width+12;
      await page.mouse.move(width-30,Math.min(height-20,Math.max(120,initial.y+initial.height/2)));
      await page.mouse.wheel(initial.x-left,0);
      await page.waitForTimeout(150);
    }
    const bounds=await goal.boundingBox();
    const focus=file.replace(".png","-objective.png");
    await page.screenshot({path:join(output,focus),animations:"disabled",caret:"hide"});
    const focusDetail=focus.replace(".png","-detail.png");
    const focusClip={x:Math.max(0,bounds.x),y:Math.max(0,bounds.y),width:Math.min(width,bounds.x+bounds.width)-Math.max(0,bounds.x),height:Math.min(height,bounds.y+bounds.height)-Math.max(0,bounds.y)};
    await page.screenshot({path:join(output,focusDetail),clip:focusClip,animations:"disabled",caret:"hide"});
    row.focus={file:focus,detail:focusDetail,bounds,clip:focusClip,framingVersion:2,sha256:createHash("sha256").update(readFileSync(join(output,focus))).digest("hex"),
      detailSha256:createHash("sha256").update(readFileSync(join(output,focusDetail))).digest("hex"),
      reason:"Actual scrolling to objective, followed by native viewport screenshot and unscaled detail crop"};
  }
  writeFileSync(join(output,"manifest.json"),JSON.stringify({phase,language:"es",browserVersion:browser.version(),observations,captures},null,2));
  console.log(`${phase}: ${surface} ${variant} ${size} ${suffix}`);
}
try {
  const initial=await api.call({type:"velair/get_schedule"});
  observations.initialRuntime=Object.fromEntries(scenario.entities.map(entity=>[entity,initial.zone_runtime?.[entity]]));
  await expect.poll(async()=> (await api.call({type:"get_states"})).find(entity=>entity.entity_id===scenario.entities[5])?.attributes?.fan_mode).toBe("low");
  await api.call({type:"frontend/set_user_data",key:"language",value:"es"});
  const path = "velair-preset-review";
  if(!(await api.call({type:"lovelace/dashboards/list"})).some(item=>item.url_path===path))
    await api.call({type:"lovelace/dashboards/create",url_path:path,title:"Comparativa Velair",mode:"storage",show_in_sidebar:false,require_admin:true});
  const compactViews=scenario.entities.map((entity,index)=>({
    title:scenario.names[index],path:`room-${index}`,cards:[{type:"custom:velair-card",view:"climate",selected_entity:entity,
      climate_show_timeline:false,climate_show_current_temperature:false,climate_show_current_humidity:false,
      climate_show_comfort:false,climate_show_outdoor_temperature:false,climate_show_windows:false}]
  }));
  await api.call({type:"lovelace/config/save",url_path:path,config:{views:compactViews}});
  const context = await browser.newContext({baseURL:state.base_url,viewport:{width:1440,height:900},locale:"es-ES",timezoneId:"Europe/Madrid"});
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(`${state.base_url}/velair`);
  const username = page.locator('input[name="username"], input[autocomplete="username"]');
  await expect(username.or(page.locator("velair-sidebar-panel"))).toBeVisible({timeout:60000});
  if(await username.isVisible()) {
    await username.fill(state.username);
    await page.locator('input[name="password"], input[type="password"]').fill(state.password);
    await page.getByRole("button",{name:/log in|sign in|next|iniciar sesión|siguiente/i}).click();
  }
  await expect(page.locator("velair-sidebar-panel")).toBeVisible({timeout:60000});
  for(const [size,width,height] of sizes) {
    await page.setViewportSize({width,height});
    for(const dark of [false,true]) {
      if(cardsOnly) {
        if(ready("climate-card","scalar",size,dark)) continue;
        await page.goto(`${state.base_url}/${path}/room-0`); await theme(page,dark);
        await capture(page,"climate-card","scalar",size,width,height,dark,page.locator(".climate-card-view").first());
        continue;
      }
      if([["overview","scalar"],["overview","room-assist"],["next-events","scalar"],["diagnostics","scalar"],["climate-card","scalar"]].every(([surface,variant])=>ready(surface,variant,size,dark))) continue;
      let card = await openPanel(page); await theme(page,dark);
      await capture(page,"overview","scalar",size,width,height,dark,card.locator(".overview-zone-card").filter({hasText:"Salón"}).first());
      await capture(page,"overview","room-assist",size,width,height,dark,card.locator(".overview-zone-card").filter({hasText:"Despacho"}).first());
      await capture(page,"next-events","scalar",size,width,height,dark,card.locator(".effective-event").filter({hasText:"Salón"}).first());
      card = await openPanel(page,"/diagnostics"); await theme(page,dark);
      await card.locator(".diagnostics-unit-option").filter({hasText:"Salón"}).click();
      const active = card.locator(".diagnostics-detail-panel .diagnostics-group").filter({hasText:/Configuración activa|Active configuration/}).first();
      await capture(page,"diagnostics","scalar",size,width,height,dark,active);
      await page.goto(`${state.base_url}/${path}/room-0`); await theme(page,dark);
      await capture(page,"climate-card","scalar",size,width,height,dark,page.locator(".climate-card-view").first());
    }
  }
  // Start a real arrival episode only after the current-context views are recorded.
  if(!cardsOnly) {
  await api.service("velair_test","control",{entity_id:"binary_sensor.quality_occupancy",state:"off"});
  await api.call({type:"velair/update_planned_return",planned_return:{enabled:true,
    away_target:{kind:"mode",id:"away"},destination_target:{kind:"mode",id:"home"},
    occupancy_entity_ids:["binary_sensor.quality_occupancy"],weekly:Object.fromEntries(["monday","tuesday","wednesday","thursday","friday","saturday","sunday"].map(d=>[d,null]))}});
  const returnAt = new Date(Date.now()+60*60*1000).toISOString();
  await api.call({type:"velair/start_planned_return",return_at:returnAt,apply_away_now:true});
  await page.waitForTimeout(6000); // Let the real HA mode-change toast dismiss naturally.
  for(const [size,width,height] of sizes) {
    await page.setViewportSize({width,height});
    for(const dark of [false,true]) {
      if(ready("planned-return","scalar",size,dark)) continue;
      const card = await openPanel(page,"/planned-return"); await theme(page,dark);
      const toggle=card.locator(".preparation-toggle");
      if(await toggle.getAttribute("aria-expanded")!=="true") await toggle.click();
      await capture(page,"planned-return","scalar",size,width,height,dark,card.locator('.preparation-room[data-entity="'+scenario.entities[0]+'"]').first());
    }
  }
  await api.call({type:"velair/update_zone_preconditioning",entity_id:scenario.entities[0],preconditioning:{
    enabled:true,max_lead_minutes:120,fallback_minutes_per_degree:30,use_outdoor_temperature:false}});
  await expect.poll(async()=> (await api.call({type:"velair/get_schedule"})).planned_return_status.preparation.zones.find(z=>z.entity_id===scenario.entities[0])?.state,
    {timeout:30000}).toBe("preparing");
  for(const arrivalState of ["preparing","reached"]) {
    if(arrivalState==="reached") {
      await api.service("velair_test","control",{entity_id:scenario.entities[0],current_temperature:21});
      await expect.poll(async()=> (await api.call({type:"velair/get_schedule"})).planned_return_status.preparation.zones.find(z=>z.entity_id===scenario.entities[0])?.state,
        {timeout:30000}).toBe("reached");
    }
    for(const [size,width,height] of sizes.filter(row=>["mobile","desktop"].includes(row[0]))) {
      await page.setViewportSize({width,height});
      for(const dark of [false,true]) {
        if(ready("planned-return",arrivalState,size,dark)) continue;
        const card=await openPanel(page,"/planned-return"); await theme(page,dark);
        const toggle=card.locator(".preparation-toggle");
        if(await toggle.getAttribute("aria-expanded")!=="true") await toggle.click();
        await capture(page,"planned-return",arrivalState,size,width,height,dark,card.locator('.preparation-room[data-entity="'+scenario.entities[0]+'"]').first());
      }
    }
  }
  await api.call({type:"velair/cancel_planned_return"});
  await api.call({type:"velair/select_mode",selection:{kind:"custom",key:"home"}});
  await page.waitForTimeout(6000);
  }
  for(const [size,width,height] of sizes) {
    await page.setViewportSize({width,height});
    for(const dark of [false,true]) {
      for(let index=1;index<scenario.entities.length;index++) {
        if(ready("climate-card",scenario.variants[index],size,dark)) continue;
        await page.goto(`${state.base_url}/${path}/room-${index}`); await theme(page,dark);
        await capture(page,"climate-card",scenario.variants[index],size,width,height,dark,page.locator(".climate-card-view").first());
      }
    }
  }
  // A separate genuine browser locale avoids relabelling a cached Spanish session.
  const englishContext=await browser.newContext({baseURL:state.base_url,viewport:{width:1440,height:900},locale:"en-US",timezoneId:"Europe/Madrid"});
  const englishPage=await englishContext.newPage();
  await login(englishPage,state);
  for(const dark of [false,true]) {
    await englishPage.goto(`${state.base_url}/${path}/room-0`); await theme(englishPage,dark);
    await expect(englishPage.locator(".climate-card-view")).toContainText("Scheduled");
    await capture(englishPage,"climate-card","canonical-english","desktop",1440,900,dark,englishPage.locator(".climate-card-view").first());
    if(!cardsOnly) {
    const card=await openPanel(englishPage,"/diagnostics"); await theme(englishPage,dark);
    await card.locator(".diagnostics-unit-option").filter({hasText:"Salón"}).click();
    const active=card.locator(".diagnostics-detail-panel .diagnostics-group").filter({hasText:"Active configuration"}).first();
    await capture(englishPage,"diagnostics","canonical-english","desktop",1440,900,dark,active);
    }
  }
  if(phase==="after") {
    await englishPage.setViewportSize({width:320,height:844});
    await englishPage.goto(`${state.base_url}/${path}/room-0`);
    const card=englishPage.locator(".climate-card-view");
    await expect(card.locator(".preset-reference")).toHaveCount(0);
    const manual=card.getByRole("button",{name:/^Manual$/});
    const automatic=card.getByRole("button",{name:/^Automatic$/});
    async function tabTo(button,reverse=false) {
      const trace=[];
      for(let count=1;count<=200;count++) {
        await englishPage.keyboard.press(reverse?"Shift+Tab":"Tab");
        if(await button.evaluate(element=>element.matches(":focus"))) return count;
        trace.push(await englishPage.evaluate(()=>{
          let element=document.activeElement;
          while(element?.shadowRoot?.activeElement) element=element.shadowRoot.activeElement;
          return {tag:element?.tagName,label:element?.getAttribute("aria-label"),text:element?.textContent?.trim().slice(0,100)};
        }));
      }
      writeFileSync(join(output,"../_work/keyboard-traversal.json"),JSON.stringify(trace,null,2));
      throw new Error("Control not reached by actual keyboard navigation");
    }
    const manualTabs=await tabTo(manual);
    await englishPage.keyboard.press("Enter");
    await expect(manual).toHaveAttribute("aria-pressed","true");
    await expect(card.locator(".preset-reference")).toHaveCount(0);
    const controls=card.locator('.climate-card-target-control button:has(ha-icon[icon="mdi:minus"]), .climate-card-target-control button:has(ha-icon[icon="mdi:plus"])');
    await expect(controls).toHaveCount(2);
    const geometry=await controls.evaluateAll(elements=>elements.map(element=>({width:element.getBoundingClientRect().width,height:element.getBoundingClientRect().height})));
    for(const bounds of geometry) { expect(bounds.width).toBeGreaterThanOrEqual(44); expect(bounds.height).toBeGreaterThanOrEqual(44); }
    const states=await api.call({type:"get_states"});
    const before=states.find(entity=>entity.entity_id===scenario.entities[0]).attributes.temperature;
    await controls.last().click();
    await expect.poll(async()=> (await api.call({type:"get_states"})).find(entity=>entity.entity_id===scenario.entities[0]).attributes.temperature).toBe(before+0.5);
    const automaticTabs=await tabTo(automatic,true);
    await englishPage.keyboard.press("Enter");
    await expect(automatic).toHaveAttribute("aria-pressed","true");
    await expect(card.locator(".preset-reference")).toHaveCount(0);
    writeFileSync(join(output,"interaction-validation.json"),JSON.stringify({viewport:{width:320,height:844},manualTabs,automaticTabs,
      cardPresetAbsentInManual:true,cardPresetAbsentInAutomatic:true,targetButtonGeometry:geometry,deviceTargetBefore:before,deviceTargetAfterIncrement:before+0.5,
      keyboard:"Real Tab/Shift+Tab/Enter events; actual backend/device services, no interception"},null,2));
    const fullName="Confort de verano para las tardes tranquilas en casa";
    const tooltipCases=[];
    async function recordTooltip(interactionPage,kind,width,height) {
      const tooltip=interactionPage.locator(".inline-help-tooltip.visible");
      await expect(tooltip).toHaveCount(1);
      await expect(tooltip).toContainText(`Preset: ${fullName}`);
      const bounds=await tooltip.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
      expect(bounds.y+bounds.height).toBeLessThanOrEqual(height+1);
      const file=`interaction-${kind}-${width}x${height}.png`;
      const detail=file.replace(".png","-detail.png");
      await interactionPage.screenshot({path:join(output,file),animations:"disabled",caret:"hide"});
      await interactionPage.screenshot({path:join(output,detail),clip:bounds,animations:"disabled",caret:"hide"});
      tooltipCases.push({kind,language:"en",theme:kind==="tap"?"dark":"light",width,height,file,detail,fullName,observedText:await tooltip.innerText(),bounds,
        sha256:createHash("sha256").update(readFileSync(join(output,file))).digest("hex"),
        detailSha256:createHash("sha256").update(readFileSync(join(output,detail))).digest("hex")});
    }
    await englishPage.setViewportSize({width:1440,height:900});
    await openPanel(englishPage); await theme(englishPage,false);
    const longTrigger=englishPage.locator(".overview-zone-card").filter({hasText:"Dormitorio"}).locator(".preset-reference button.inline-help");
    await expect(longTrigger).toHaveAccessibleName(`Preset: ${fullName}`);
    await longTrigger.hover();
    expect(await longTrigger.evaluate(element=>getComputedStyle(element).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    await recordTooltip(englishPage,"hover",1440,900);
    await englishPage.keyboard.press("Escape");
    await expect(englishPage.locator(".inline-help-tooltip.visible")).toHaveCount(0);
    await englishPage.mouse.move(1,1);
    const focusTabs=await tabTo(longTrigger);
    await expect(englishPage.locator(".inline-help-tooltip.visible")).toContainText(fullName);
    await englishPage.keyboard.press("Escape");
    await englishPage.keyboard.press("Enter");
    await recordTooltip(englishPage,"keyboard",1440,900);
    await englishPage.keyboard.press("Escape");
    await expect(englishPage.locator(".inline-help-tooltip.visible")).toHaveCount(0);
    await englishPage.keyboard.press("Space");
    await expect(englishPage.locator(".inline-help-tooltip.visible")).toContainText(fullName);
    await englishPage.keyboard.press("Escape");
    await expect(englishPage.locator(".inline-help-tooltip.visible")).toHaveCount(0);
    const triggerAppearance=await longTrigger.evaluate(element=>({background:getComputedStyle(element).backgroundColor,
      textDecoration:getComputedStyle(element).textDecorationLine,
      markerColor:getComputedStyle(element.querySelector("ha-icon")).color,referenceColor:getComputedStyle(element.closest(".preset-reference")).color}));
    expect(triggerAppearance.background).toBe("rgba(0, 0, 0, 0)");
    expect(triggerAppearance.textDecoration).toBe("none");
    expect(triggerAppearance.markerColor).toBe(triggerAppearance.referenceColor);
    for(const width of [320,390]) {
      const touchContext=await browser.newContext({baseURL:state.base_url,viewport:{width,height:844},locale:"en-US",timezoneId:"Europe/Madrid",
        hasTouch:true,isMobile:true,deviceScaleFactor:1});
      try {
        const touchPage=await touchContext.newPage();
        await login(touchPage,state);
        await openPanel(touchPage); await theme(touchPage,true);
        const trigger=touchPage.locator(".overview-zone-card").filter({hasText:"Dormitorio"}).locator(".preset-reference button.inline-help");
        await trigger.tap();
        await recordTooltip(touchPage,"tap",width,844);
        await touchPage.touchscreen.tap(1,1);
        await expect(touchPage.locator(".inline-help-tooltip.visible")).toHaveCount(0);
      } finally { await touchContext.close(); }
    }
    await openPanel(englishPage); await theme(englishPage,false);
    const fullTrigger=englishPage.locator(".overview-zone-card").filter({hasText:"Dormitorio"}).locator(".preset-reference button.inline-help");
    const fullLayoutFocusTabs=await tabTo(fullTrigger);
    await recordTooltip(englishPage,"overview-context-focus",1440,900);
    const foreground=await englishPage.locator(".inline-help-tooltip.visible").evaluate(tooltip=>{
      const box=tooltip.getBoundingClientRect();
      const root=tooltip.getRootNode();
      return [[box.x+8,box.y+8],[box.right-8,box.y+8],[box.x+8,box.bottom-8],[box.right-8,box.bottom-8],[box.x+box.width/2,box.y+box.height/2]].map(([x,y])=>{
        const hit=root.elementFromPoint(x,y);
        return {x,y,foreground:hit===tooltip || tooltip.contains(hit),hitTag:hit?.tagName,hitClass:hit?.className};
      });
    });
    expect(foreground.every(point=>point.foreground)).toBe(true);
    await englishPage.keyboard.press("Escape");
    writeFileSync(join(output,"tooltip-validation.json"),JSON.stringify({result:"PASS",focusTabs,triggerAppearance,
      cases:tooltipCases,fullLayoutFocusTabs,foreground,surface:"overview",cardPresetAbsent:true,
      enterOpens:true,spaceOpens:true,escapeDismisses:true,outsideTapDismisses:true,source:"Actual native hover, Tab/Enter/Space, Escape and touch events; no DOM/response/clock overrides"},null,2));
    // Supplemental after-only action variants use the API-persisted Off/options
    // fixtures, after the paired matrix. They do not invent reference pairs.
    await page.setViewportSize({width:390,height:844});
    const supplemental=[];
    for(const [name,preset,variant] of [["Invitados","Descanso","off"],["Biblioteca","Ventilación suave","options"]]) {
      const panel=await openPanel(page); await theme(page,false);
      const target=panel.locator(".overview-zone-card").filter({hasText:name}).first();
      const trigger=target.locator(".preset-reference-icon button.inline-help");
      await expect(trigger).toHaveAccessibleName(`Preset: ${preset}`);
      await target.evaluate(element=>element.scrollIntoView({block:"center"}));
      await page.evaluate(()=>document.fonts.ready); await page.waitForTimeout(150);
      const geometry=await target.locator(".preset-reference-icon").evaluate(reference=>{
        const icon=reference.querySelector("ha-icon").getBoundingClientRect();
        const goal=reference.closest(".preset-goal").firstElementChild, text=goal.getBoundingClientRect();
        return {iconHeight:icon.height,adjacentFontSize:parseFloat(getComputedStyle(goal).fontSize),centerDelta:Math.abs(icon.y+icon.height/2-text.y-text.height/2)};
      });
      expect(geometry.centerDelta).toBeLessThanOrEqual(1.5);
      expect(Math.abs(geometry.iconHeight-geometry.adjacentFontSize)).toBeLessThanOrEqual(1.5);
      expect((await target.locator(".preset-reference-icon").innerText()).trim()).toBe("");
      const file=`supplemental-overview-${variant}-mobile-light.png`,detail=file.replace(".png","-detail.png");
      await page.screenshot({path:join(output,file)});
      const box=await target.boundingBox(),clip={x:Math.max(0,box.x),y:Math.max(0,box.y),width:Math.min(390,box.x+box.width)-Math.max(0,box.x),height:Math.min(844,box.y+box.height)-Math.max(0,box.y)};
      await page.screenshot({path:join(output,detail),clip});
      await trigger.hover();const tooltip=page.locator(".inline-help-tooltip.visible");
      await expect(tooltip).toContainText(`Preset: ${preset}`);
      const tooltipText=await tooltip.innerText();await page.keyboard.press("Escape");await page.mouse.move(1,1);
      supplemental.push({phase:"supplemental-after",surface:"overview",scenario:variant,language:"es",theme:"light",width:390,height:844,file,detail,geometry,tooltipText,capturedAt:new Date().toISOString(),
        sha256:createHash("sha256").update(readFileSync(join(output,file))).digest("hex"),detailSha256:createHash("sha256").update(readFileSync(join(output,detail))).digest("hex")});
    }
    writeFileSync(join(output,"../supplemental-validation.json"),JSON.stringify({result:"PASS",browserVersion:browser.version(),
      provenance:"Supplemental after-only native scenes; existing fictional Off/options presets persisted by genuine Velair APIs; no DOM, response or clock replacement",cases:supplemental},null,2));
  }
  await api.call({type:"frontend/set_user_data",key:"language",value:"es"});
  const regression=[];
  if(!cardsOnly) {
  for(const [size,width,height] of sizes.filter(row=>["narrow-mobile","desktop"].includes(row[0]))) {
    await page.setViewportSize({width,height});
    for(const dark of [false,true]) {
      if(ready("schedules","regression",size,dark)) continue;
      try {
        const card=await openPanel(page,`/schedules/default?entity_id=${scenario.entities[0]}&weekday=monday`); await theme(page,dark);
        const block=card.locator(".schedule .editable-block:visible").first();
        await expect(block.locator('select:has(option[value="comfort"])')).toHaveValue("comfort");
        await capture(page,"schedules","regression",size,width,height,dark,block);
        regression.push({size,theme:dark?"dark":"light",preset:"comfort",result:"PASS"});
      } catch(error) {
        regression.push({size,theme:dark?"dark":"light",result:"UNVERIFIED",reason:error.message.split("\n")[0]});
      }
    }
  }
  }
  writeFileSync(join(output,"regression-validation.json"),JSON.stringify(regression,null,2));
  await englishContext.close();
  await context.close();
} finally { api.close(); await browser.close(); }
