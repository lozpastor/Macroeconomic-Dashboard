import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import type {Dataset} from "./dataset";
import {applyObservedGaps} from "./gapfill";
import {applyOfficialBackfill,applyTradeHistory} from "./official-backfill";
import {explicitDataPlan,directPlan,executePlan} from "./assistant-engine";
import {emptyPlan,METRICS,type Context,type Operation} from "./assistant-contract";
import {tradeIntent,buildTradeBreakdown,tradeRecord,categoryShare,tradeHistory,executeTradeFlows} from "./assistant-trade";
import {suggestedQuestions,causalHypotheses} from "./assistant-suggestions";
const load=(file:string)=>JSON.parse(readFileSync("public/data/"+file+".json","utf8"));
const data:Dataset=load("gdp-dataset");
applyObservedGaps(data,load("observed-gaps"));applyOfficialBackfill(data,load("official-backfill"),load("us-official"),load("weo-observed"));applyTradeHistory(data,load("trade-history"));
const countries=["ESP","DEU","ITA","FRA","USA","CHN","GBR","JPN","CAN","AUS","BRA","MEX","IND","KOR","NLD","PRT"];
const sample={...data,countries:data.countries.filter(c=>countries.includes(c.iso3))};
const context:Context={metric:"gdp",frequency:"A",countries:["USA","CHN"],period:"2025",lang:"es"};
const indicators=[["gdp","PIB"],["gdpPerCapita","PIB per capita"],["industrial","producción industrial"],["retail","ventas minoristas"],["cpi","IPC"],["cpiCore","IPC subyacente"],["unemployment","desempleo"],["cci","confianza"],["publicDebt","deuda"],["deficit","déficit"],["bondYield","bono"],["riskPremium","prima de riesgo"],["exports","exportaciones"],["imports","importaciones"],["tradeBalance","balanza comercial"]];
const operations:[Operation,string][]=[["series","Valores"],["max","Máximo"],["min","Mínimo"],["mean","Media"],["median","Mediana"],["volatility","Volatilidad"],["range","Rango"],["relativeChange","Variación porcentual"],["change","Cambio"]];
const close=(a:number,b:number)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
describe("Analyst benchmark (real merged snapshot, deterministic, no AI calls)",()=>{
 it("validates natural-language requests and independent numerical oracles",()=>{
  const failures:string[]=[];let tests=0,withData=0,empty=0,undefinedStat=0;
  for(const c of sample.countries)for(const [metric,label] of indicators)for(const [from,to] of [["2005","2014"],["2015","2025"]])for(const [op,word] of operations){
   const q=word+" de "+label+" en "+c.name+" desde "+from+" hasta "+to;
   tests++;const p=explicitDataPlan(q,context,sample);
   if(!p||p.metric!==metric||p.operation!==op||p.countries.length!==1||p.countries[0]!==c.iso3||p.from!==from||p.to!==to){failures.push(q+" → "+JSON.stringify(p));continue;}
   const source:Record<string,number>=METRICS[metric].kind==="trade"?Object.fromEntries(Object.entries(c.tradeAnnual??{}).map(([k,v])=>[k,v[metric==="tradeBalance"?"balShare":metric as "exports"|"imports"]])):((c.series as Record<string,Record<string,Record<string,number>>>)[metric]?.[p.frequency]??{});
   const expected=Object.entries(source).filter(([k,v])=>k.slice(0,4)>=from&&k.slice(0,4)<=to&&Number.isFinite(v)).sort(([a],[b])=>a.localeCompare(b));
   const r=executePlan(sample,p,"es"),vals=expected.map(x=>x[1]),sorted=[...vals].sort((a,b)=>a-b);
   if(JSON.stringify(r.series[0]?.points.map(x=>[x.period,x.value]))!==JSON.stringify(expected)||r.series[0]?.points.some(x=>!x.source.name||!x.source.url)){failures.push(q+" observations");continue;}
   if(!vals.length){empty++;if(r.rows.length)failures.push(q+" invented value");continue;}
   withData++;const avg=vals.reduce((s,n)=>s+n,0)/vals.length;
   let v:number|undefined=vals.at(-1);
   if(op==="min")v=sorted[0];if(op==="max")v=sorted.at(-1);if(op==="mean")v=avg;
   if(op==="median")v=(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.ceil((sorted.length-1)/2)])/2;
   if(op==="volatility")v=vals.length>1?Math.sqrt(vals.map(x=>(x-avg)**2).reduce((a,b)=>a+b)/vals.length):undefined;
   if(op==="range")v=vals.length>1?sorted.at(-1)!-sorted[0]:undefined;
   if(op==="change")v=vals.length>1?vals.at(-1)!-vals[0]:undefined;
   if(op==="relativeChange")v=vals.length>1&&vals[0]>0?100*(vals.at(-1)!/vals[0]-1):undefined;
   if(v===undefined){undefinedStat++;if(r.rows.length)failures.push(q+" undefined");}else if(!r.rows.length||!close(r.rows[0].value,v))failures.push(q+" numeric "+r.rows[0]?.value+" vs "+v);
  }
  console.log("BENCHMARK",{tests,withData,empty,undefinedStat,failures:failures.length});expect(failures.slice(0,15)).toEqual([]);expect(tests).toBeGreaterThan(4000);
 },60000);
 it("preserves country scope across 120 three-turn analytic conversations",()=>{
  let conversations=0,turns=0;
  for(let i=0;i<sample.countries.length;i++)for(let j=i+1;j<sample.countries.length;j++){
   const a=sample.countries[i],b=sample.countries[j],keys=[a.iso3,b.iso3].sort();
   const first=explicitDataPlan("Compara la deuda de "+a.name+" y "+b.name+" desde 2015 hasta 2025",context,sample)!;
   expect(first.countries.slice().sort()).toEqual(keys);turns++;
   const second=explicitDataPlan("Ahora compara estos países con el desempleo desde 2015 hasta 2025",{...context,lastPlan:first},sample)!;
   expect(second.countries.slice().sort()).toEqual(keys);expect(second.metric).toBe("unemployment");turns++;
   const third=explicitDataPlan("¿Cuál fue la media del periodo?",{...context,lastPlan:second},sample)!;
   expect(third).toMatchObject({operation:"mean",metric:"unemployment",from:"2015",to:"2025"});expect(third.countries.slice().sort()).toEqual(keys);turns++;conversations++;
  }
  console.log("CONVERSATIONS",{conversations,turns});
 },60000);
 it("separates trade totals and observed product categories, including the reported follow-up",()=>{
  const first=explicitDataPlan("¿Cómo han evolucionado las exportaciones de China y EE. UU.?",context,sample)!;
  const follow=tradeIntent("y como se desglosan las exportaciones e importanciones por categorias?",{...context,lastPlan:first},sample);
  expect(follow.kind).toBe("plan");if(follow.kind!=="plan")throw Error("trade");
  expect(follow.plan).toMatchObject({operation:"tradeBreakdown",metric:"tradeBoth"});
  const result=buildTradeBreakdown(sample,follow.plan,"es");
  expect(result.defaultYear).toBe("2025");expect(result.countries.map(c=>c.iso3).sort()).toEqual(["CHN","USA"]);
  expect(result.categories.length).toBe(12);
  for(const c of result.countries)for(const flow of result.flows){
   const r=tradeRecord(result,c.iso3,"2025",flow)!;expect(Object.keys(r.values)).toHaveLength(12);
   expect(r.sum).toBeGreaterThan(0);expect(Object.keys(r.values).reduce((a,k)=>a+categoryShare(r,k)!,0)).toBeCloseTo(100,8);
  }
  const two=tradeIntent("Compara las exportaciones e importaciones de China y EE. UU. desde 2010",context,sample);
  expect(two.kind).toBe("plan");if(two.kind==="plan")expect(executeTradeFlows(sample,two.plan,"es").map(r=>r.plan.metric)).toEqual(["exports","imports"]);
  const prior=tradeIntent("¿Y en 2022?",{...context,lastPlan:follow.plan},sample);
  expect(prior.kind).toBe("plan");if(prior.kind==="plan")expect(prior.plan).toMatchObject({from:"2022",to:"2022",operation:"tradeBreakdown"});
  expect(suggestedQuestions("es",follow.plan,undefined,result).some(q=>q.includes("categor"))).toBe(true);
  console.log("CHN/USA 2025",result.records.filter(r=>r.year==="2025").map(r=>[r.country,r.flow,r.sum]));
 });
 it("checks category coverage, missing values and exact annual records across country pairs",()=>{
  let scenarios=0;
  for(let i=0;i<sample.countries.length;i++)for(let j=i+1;j<sample.countries.length;j++)for(const metric of ["exports","imports","tradeBoth"])for(const year of ["2010","2020","2025"]){
   const keys=[sample.countries[i].iso3,sample.countries[j].iso3];
   const p=emptyPlan({metric,operation:"tradeBreakdown",countries:keys,from:year,to:year});
   const r=buildTradeBreakdown(sample,p,"es");scenarios++;
   expect(r.records.every(x=>x.year===year&&keys.includes(x.country))).toBe(true);
   for(const c of r.countries)for(const f of r.flows)for(const k of r.categories){
    const t=tradeRecord(r,c.iso3,year,f);const history=tradeHistory(r,c.iso3,f,k);
    expect(history[year]).toBe(t?.values[k]);if(t&&t.sum>0&&Object.hasOwn(t.values,k))expect(categoryShare(t,k)).toBeCloseTo(t.values[k]/t.sum*100,10);else expect(categoryShare(t,k)).toBeNull();
   }
  }
  console.log("TRADE SCENARIOS",scenarios);
 },60000);
 it("audits product coverage for every country in the dashboard, not just major economies",()=>{
  let covered=0,completeBoth=0,records=0,checks=0;const noData:string[]=[],partial:string[]=[];
  for(const c of data.countries){
   const p=emptyPlan({metric:"tradeBoth",operation:"tradeBreakdown",countries:[c.iso3],from:"2005"});
   const r=buildTradeBreakdown(data,p,"es");checks++;
   expect(r.countries.map(x=>x.iso3)).toEqual([c.iso3]);
   if(!r.records.length){noData.push(c.iso3);continue;}
   covered++;records+=r.records.length;
   if(r.commonYears.length)completeBoth++;else partial.push(c.iso3);
   for(const row of r.records){expect(row.country).toBe(c.iso3);expect(row.year>="2005").toBe(true);expect(row.source.name).toBeTruthy();expect(row.source.url).toBeTruthy();}
   expect(r.defaultYear).toBe(r.commonYears[0]??r.years[0]);
  }
  console.log("ALL-COUNTRY TRADE COVERAGE",{checks,covered,completeBoth,records,noData,partial});
  expect(checks).toEqual(data.countries.length);
 },60000);
 it("causal hypotheses explicitly disclaim causal identification",()=>{for(const [m] of indicators)expect(causalHypotheses(m,"es")).toContain("no causas demostradas");});
});
