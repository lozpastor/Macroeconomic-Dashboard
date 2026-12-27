import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import type {Dataset} from "./dataset";
import {applyObservedGaps} from "./gapfill";
import {applyOfficialBackfill,applyTradeHistory} from "./official-backfill";
import {emptyPlan,type Context,type Plan} from "./assistant-contract";
import {executePlan,explicitDataPlan} from "./assistant-engine";
import {buildTradeBreakdown,executeTradeFlows} from "./assistant-trade";
import {appendMessages,analysisEntries,chooseAnalysis,clampPanelWidth,editCountryPlan,editAnalysisPlan,focusedAnalysis,newConversation,newWorkspace,plannerHistory,type Conversation,type Message} from "./assistant-conversation";
const load=(file:string)=>JSON.parse(readFileSync("public/data/"+file+".json","utf8"));
const data:Dataset=load("gdp-dataset");applyObservedGaps(data,load("observed-gaps"));applyOfficialBackfill(data,load("official-backfill"),load("us-official"),load("weo-observed"));applyTradeHistory(data,load("trade-history"));
const context:Context={metric:"gdp",frequency:"A",countries:["CHN","USA"],period:"2025",lang:"es"};
const original=emptyPlan({metric:"unemployment",frequency:"M",countries:["ITA","DEU","FRA"],from:"2015",to:"2026",chart:"bar"});
function edited(q:string,base=original,ctx=context){const e=editCountryPlan(q,base,ctx,data);expect(e.kind).toBe("plan");if(e.kind!=="plan")throw Error(q);return e.plan;}
function answer(plan:Plan):Message{return {role:"assistant",plan,result:executePlan(data,plan,"es")};}
describe("Macro AI conversation workspace",()=>{
 it("regression: adds Spain to Italy/Germany/France preserving all previous query fields",()=>{
  const plan=edited("Añade España a la comparativa");
  expect(plan).toEqual({...original,countries:["ITA","DEU","FRA","ESP"]});
  expect(executePlan(data,plan,"es").series.map(s=>s.key)).toEqual(["ITA","DEU","FRA","ESP"]);
  expect(edited("Añade Japón a la comparativa",plan)).toMatchObject({countries:["ITA","DEU","FRA","ESP","JPN"],from:"2015",to:"2026",chart:"bar"});
 });
 it("adds, removes, deduplicates, and clarifies unknown or excessive selections",()=>{
  expect(edited("Incluye también Japón")).toMatchObject({countries:["ITA","DEU","FRA","JPN"]});
  expect(edited("¿Y Japón?")).toMatchObject({countries:["ITA","DEU","FRA","JPN"]});
  expect(edited("Quita Alemania")).toMatchObject({countries:["ITA","FRA"]});
  expect(edited("Sustituye Francia por Japón")).toMatchObject({countries:["ITA","DEU","JPN"]});
  expect(edited("Quita Francia y añade Japón")).toMatchObject({countries:["ITA","DEU","JPN"]});
  expect(edited("Añade Japón y quita Francia")).toMatchObject({countries:["ITA","DEU","JPN"]});
  expect(edited("Añade Italia")).toEqual(original);
  expect(editCountryPlan("Añade Atlántida",original,context,data)).toEqual({kind:"unknownCountry"});
  expect(editCountryPlan("Añade España, Japón y Canadá",original,context,data)).toEqual({kind:"tooMany"});
  expect(editCountryPlan("Quita Italia, Alemania y Francia",original,context,data)).toEqual({kind:"empty"});
  expect(editCountryPlan("Añade Japón",undefined,context,data)).toEqual({kind:"missingBase"});
 });
 it("does not turn threshold or computed operations into ordinary series",()=>{
  const threshold={...original,operation:"thresholdCount" as const,threshold:10,operator:">" as const};
  expect(edited("Añade España",threshold)).toEqual({...threshold,countries:[...threshold.countries,"ESP"]});
  const mean={...original,operation:"mean" as const};
  expect(edited("Añade España",mean)).toEqual({...mean,countries:[...mean.countries,"ESP"]});
 });
 it("extends both trade flows and category breakdowns rather than restarting totals",()=>{
  for(const operation of ["tradeBreakdown","tradeFlows"] as const){
   const base=emptyPlan({metric:"tradeBoth",operation,countries:["CHN","USA"],from:"2015",to:"2025"});
   const p=edited("Añade Alemania",base);
   expect(p).toEqual({...base,countries:["CHN","USA","DEU"]});
   if(operation==="tradeBreakdown"){
    const r=buildTradeBreakdown(data,p,"es","machinery");expect(r.countries.map(c=>c.iso3)).toEqual(["CHN","USA","DEU"]);expect(r.flows).toEqual(["exports","imports"]);expect(r.initialCategory).toBe("machinery");
   }else expect(executeTradeFlows(data,p,"es").map(r=>r.plan.countries)).toEqual([p.countries,p.countries]);
  }
 });
 it("patches periods, frequency, chart and metric while keeping countries",()=>{
  const p=editAnalysisPlan("Amplía hasta 2025",original);
  expect(p).toMatchObject({kind:"plan",plan:{from:"2015",to:"2025",countries:original.countries,metric:"unemployment"}});
  expect(editAnalysisPlan("¿Y en 2022?",original)).toMatchObject({kind:"plan",plan:{from:"2022",to:"2022"}});
  expect(editAnalysisPlan("Ponlo en líneas",original)).toMatchObject({kind:"plan",plan:{chart:"line",countries:original.countries}});
  expect(editAnalysisPlan("¿Y en España en 2022?",original,context,data)).toEqual({kind:"none"});
  expect(editAnalysisPlan("Ahora con la inflación",original)).toMatchObject({kind:"plan",plan:{metric:"cpi",from:"2015",to:"2026",countries:original.countries}});
 });
 it("recovers earlier analyses by metric and ordinal after unrelated questions",()=>{
  const debt=emptyPlan({metric:"publicDebt",countries:["ESP","DEU"],from:"2005",to:"2025"});
  let chat=appendMessages(newConversation("a"),[{role:"user",text:"Compara deuda de España y Alemania"},answer(debt),{role:"user",text:"Compara la tasa de desempleo"},answer(original),{role:"user",text:"¿Qué significa?"},{role:"assistant",text:"Explicación"}]);
  expect(focusedAnalysis(chat)?.plan).toEqual(original);
  expect(chooseAnalysis("Volvamos al análisis de deuda",chat).entry?.plan).toEqual(debt);
  expect(chooseAnalysis("Añade Japón al primer gráfico",chat).entry?.plan).toEqual(debt);
  expect(chooseAnalysis("Añade Japón a la comparativa de deuda",chat).entry?.plan).toEqual(debt);
  expect(chooseAnalysis("Añade Japón a la comparativa 8",chat).missing).toBe(true);
  expect(chooseAnalysis("Haz una comparativa de inflación de Francia e Italia",chat).missing).toBe(false);
  chat={...chat,focus:1};
  expect(chooseAnalysis("Añade Japón",chat).entry?.plan).toEqual(debt);
  expect(edited("Añade Japón",chooseAnalysis("Añade Japón",chat).entry!.plan)).toEqual({...debt,countries:["ESP","DEU","JPN"]});
 });
 it("preserves complete chat snapshots after serialization and isolates conversations",()=>{
  const a=appendMessages(newConversation("a",1),[{role:"user",text:"Compara desempleo"},answer(original)],2);
  const b=appendMessages(newConversation("b",3),[{role:"user",text:"¿Qué es el PIB?"},{role:"assistant",text:"Definición"}],4);
  const snapshot={...newWorkspace("a"),chats:[a,b],activeId:"a",width:890,historyOpen:false};
  const restored=JSON.parse(JSON.stringify(snapshot)) as typeof snapshot;
  expect(restored).toEqual(snapshot);
  expect(focusedAnalysis(restored.chats[0])?.plan).toEqual(original);
  expect(focusedAnalysis(restored.chats[1])).toBeUndefined();
  expect(restored.chats[0].title).toBe("Compara desempleo");
  expect(analysisEntries(restored.chats[0].messages)).toHaveLength(1);
 });
 it("bounds remote planner history and keeps raw series local",()=>{
  const m=Array.from({length:20},(_,i)=>({role:"user" as const,text:"x".repeat(900)}));
  const chat=appendMessages(newConversation("a"),[...m,...Array.from({length:10},()=>answer(original))]);
  const history=plannerHistory(chat.messages,focusedAnalysis(chat));
  expect(history.analyses).toHaveLength(6);expect(history.activeIndex).toBe(10);expect(history.recent.length).toBeLessThanOrEqual(8);
  expect(history.recent.every(x=>x.text.length<=350)).toBe(true);
  expect(JSON.stringify(history)).not.toContain('"points"');
 });
 it("clamps dimensions for mobile, keyboard and desktop",()=>{
  expect(clampPanelWidth(900,375)).toBe(375);expect(clampPanelWidth(200,1440)).toBe(390);expect(clampPanelWidth(900,1440)).toBe(900);expect(clampPanelWidth(2000,1440)).toBe(1440);
 });
 it("exercises additions/removals across each pair of 16 real countries and four analysis types",()=>{
  const codes=["ESP","DEU","ITA","FRA","USA","CHN","GBR","JPN","CAN","AUS","BRA","MEX","IND","KOR","NLD","PRT"];
  const subset={...data,countries:data.countries.filter(c=>codes.includes(c.iso3))};
  let cases=0;
  for(let i=0;i<codes.length;i++)for(let j=i+1;j<codes.length;j++){
   const a=codes[i],b=codes[j],c=codes[(j+1)%codes.length]===a?codes[(j+2)%codes.length]:codes[(j+1)%codes.length];
   const name=subset.countries.find(x=>x.iso3===c)!.name;
   for(const base of [emptyPlan({metric:"publicDebt",countries:[a,b],from:"2015",to:"2025"}),emptyPlan({metric:"unemployment",frequency:"M",countries:[a,b],from:"2015",to:"2025",operation:"mean"}),emptyPlan({metric:"tradeBoth",countries:[a,b],from:"2015",to:"2025",operation:"tradeFlows"}),emptyPlan({metric:"tradeBoth",countries:[a,b],from:"2020",to:"2025",operation:"tradeBreakdown"})]){
    const add=editCountryPlan("Añade "+name+" a la comparativa",base,context,subset);
    expect(add).toMatchObject({kind:"plan",plan:{...base,countries:[a,b,c]}});
    if(add.kind!=="plan")throw Error("add");const remove=editCountryPlan("Quita "+name,add.plan,context,subset);
    expect(remove).toMatchObject({kind:"plan",plan:base});cases+=2;
   }
  }
  console.log("WORKSPACE EDIT CASES",cases);expect(cases).toBe(960);
 },60000);
});
