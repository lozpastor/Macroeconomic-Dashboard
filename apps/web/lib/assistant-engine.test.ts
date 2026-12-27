import {describe,expect,it} from "vitest";
import {directPlan,explicitDataPlan,recoverDataPlan,executePlan,resultCsv,resolveCountryContext,enforceCountryContext} from "./assistant-engine";
import {emptyPlan,validatePlan,type Context} from "./assistant-contract";
import type {CountryRow,Dataset} from "./dataset";
import {readFileSync} from "node:fs";
import {applyObservedGaps} from "./gapfill";
import {applyOfficialBackfill,applyTradeHistory} from "./official-backfill";
const src={name:"Eurostat",url:"https://ec.europa.eu/eurostat/"};
const country=(iso3:string,iso2:string,name:string,series:CountryRow["series"]):CountryRow=>({iso3,iso2,name,series,continent:"Europe",region:"",center:null,currency:"EUR",trade:null});
const es=country("ESP","ES","Spain",{unemployment:{M:{"2005-01":0,"2005-03":11,"2005-04":12}},publicDebt:{A:{"2020":120,"2022":110}}});
es.observationSources={unemployment:{"2005-03":src}};
es.tradeAnnual={"2022":{exports:100,imports:120,expShare:25,impShare:30,balShare:-5}};
es.tradeAnnualSources={"2022":src};
const de=country("DEU","DE","Germany",{publicDebt:{A:{"2020":70,"2022":66,"2023":64}}});
const data={countries:[es,de],global:{},updatedAt:"2026-12-27"} as Dataset;
const ctx:Context={metric:"unemployment",frequency:"M",countries:["ESP"],period:"2025-12",lang:"es"};
describe("Macro AI queries",()=>{
 it("parses Spanish threshold and reports first observed date, not continuous status",()=>{
  const p=directPlan("¿Desde cuándo superó España el 10% de desempleo?",ctx,data)!;
  expect(p).toMatchObject({operation:"threshold",metric:"unemployment",threshold:10,operator:">",countries:["ESP"]});
  const result=executePlan(data,p,"es");
  expect(result.rows[0]).toMatchObject({period:"2005-03",value:11,count:2,source:src});
  expect(result.calendar).toEqual(["2005-01","2005-02","2005-03","2005-04"]);
  expect(result.series[0].points[0].value).toBe(0);
  expect(result.firstObserved).toBe(true);
  expect(resultCsv(result)).toContain("Eurostat");
 });
 it("distinguishes employment and unemployment and handles a threshold with years",()=>{
  expect(directPlan("¿Desde qué año la tasa de empleo española fue superior al 10%?",ctx,data)).toMatchObject({metric:"employmentRate",operation:"threshold",threshold:10});
  expect(directPlan("¿Desde 2005 cuándo superó España el 10% de desempleo?",ctx,data)).toMatchObject({from:"2005",threshold:10});
  expect(directPlan("When did Spanish unemployment exceed 10%?",{...ctx,lang:"en"},data)).toMatchObject({countries:["ESP"],threshold:10});
 });
 it("compares actual values at a common period and never invents points",()=>{
  const result=executePlan(data,emptyPlan({metric:"publicDebt",frequency:"A",operation:"rank",countries:["ESP","DEU"]}),"es");
  expect(result.rows.map(r=>[r.key,r.period,r.value])).toEqual([["ESP","2022",110],["DEU","2022",66]]);
 });
 it("uses trade provenance, negative values, and rejects invalid plans",()=>{
  const result=executePlan(data,emptyPlan({metric:"balanceValue",frequency:"A",countries:["ESP"]}),"es");
  expect(result.rows[0]).toMatchObject({value:-20,source:src});
  expect(validatePlan(emptyPlan({metric:"__proto__"}))).toBeNull();
  expect(validatePlan(emptyPlan({metric:"unemployment",frequency:"M",from:"2025-12",to:"2025-01"}))).toBeNull();
  expect(validatePlan(emptyPlan({metric:"unemployment",frequency:"A"}))).toBeNull();
  expect(directPlan("¿Qué es la inflación?",ctx,data)).toBeNull();
 });
});

describe("Explicit data queries and AI misclassification",()=>{
 const question="Cuales son los valores de desempleo en España en el 2007?";
 const unrelated:Context={metric:"gdp",frequency:"A",countries:["DEU"],period:"2025",lang:"es"};
 it("recognises the exact reported query independently of dashboard context or AI",()=>{
  const plan=explicitDataPlan(question,unrelated,data);
  expect(plan).toMatchObject({operation:"series",metric:"unemployment",frequency:"M",countries:["ESP"],from:"2007",to:"2007"});
  const wrong=emptyPlan({operation:"explain",message:""});
  expect(recoverDataPlan(wrong,plan)).toEqual(plan);
  expect(recoverDataPlan(emptyPlan({operation:"clarify"}),plan)).toEqual(plan);
 });
 it("keeps concepts and ambiguous multiple indicators for AI, and distinguishes external employment",()=>{
  expect(explicitDataPlan("¿Qué es el desempleo en España?",unrelated,data)).toBeNull();
  expect(explicitDataPlan("¿Por qué subió el desempleo de España en 2007?",unrelated,data)).toBeNull();
  expect(explicitDataPlan("¿Cuál fue el promedio del desempleo en España en 2007?",unrelated,data)).toMatchObject({operation:"mean"});
  expect(explicitDataPlan("Compara el desempleo y la inflación de España en 2007",unrelated,data)).toBeNull();
  expect(explicitDataPlan("¿Cuál fue la tasa de empleo de España en 2025 según el Banco Mundial?",unrelated,data)).toMatchObject({metric:"employmentRate",operation:"series",frequency:"A",countries:["ESP"],from:"2025",to:"2025"});
  expect(explicitDataPlan("Desempleo en España en marzo de 2007",unrelated,data)).toMatchObject({from:"2007-03",to:"2007-03"});
 });
 it("returns all twelve actual monthly observations from the merged dataset for 2007",()=>{
  const load=(file:string)=>JSON.parse(readFileSync("public/data/"+file+".json","utf8"));
  const snapshot:Dataset=load("gdp-dataset");
  applyObservedGaps(snapshot,load("observed-gaps"));applyOfficialBackfill(snapshot,load("official-backfill"),load("us-official"),load("weo-observed"));applyTradeHistory(snapshot,load("trade-history"));
  const plan=explicitDataPlan(question,unrelated,snapshot)!;
  const r=executePlan(snapshot,plan,"es");
  expect(r.observations).toBe(12);
  expect(r.series[0].points.map(p=>p.period)).toEqual(Array.from({length:12},(_,i)=>"2007-"+String(i+1).padStart(2,"0")));
  const source=snapshot.countries.find(c=>c.iso3==="ESP")!.series.unemployment!.M!;
  expect(r.series[0].points.map(p=>p.value)).toEqual(r.calendar.map(p=>source[p]));
  console.log("Consulta exacta, España 2007:",r.series[0].points.map(p=>[p.period,p.value]));
  const previous=emptyPlan({metric:"publicDebt",frequency:"A",countries:["ITA","DEU","FRA"],from:"2005"});
  const followup=explicitDataPlan("Ahora haz una comparativa de estos paises con la tasa de desempleo desde 2015 hasta 2026",{...unrelated,countries:["USA","CHN"],lastPlan:previous},snapshot)!;
  const comparison=executePlan(snapshot,followup,"es");
  expect(comparison.series.map(s=>s.key).sort()).toEqual(["DEU","FRA","ITA"]);
  expect(comparison.series.every(s=>s.points.length>0&&s.points[0].period.startsWith("2015"))).toBe(true);
  console.log("Comparativa real:",comparison.series.map(s=>({country:s.name,first:s.points[0],last:s.points.at(-1)})));
 });
});

describe("Conversation country continuity",()=>{
 const france=country("FRA","FR","France",{unemployment:{M:{"2015-01":10,"2026-01":7}}});
 const italy=country("ITA","IT","Italy",{unemployment:{M:{"2015-01":12,"2026-01":6}}});
 const germany=country("DEU","DE","Germany",{unemployment:{M:{"2015-01":5,"2026-01":3}}});
 const china=country("CHN","CN","China",{unemployment:{M:{"2015-01":4}}});
 const usa=country("USA","US","United States",{unemployment:{M:{"2015-01":5}}});
 const fixture={...data,countries:[france,italy,germany,china,usa,es]};
 const previous=emptyPlan({metric:"publicDebt",frequency:"A",countries:["ITA","DEU","FRA"],from:"2010",to:"2025"});
 const context:Context={metric:"gdp",frequency:"A",countries:["CHN","USA"],period:"2025",lang:"es",lastPlan:previous};
 it("preserves Italy, Germany and France for the user's exact follow-up despite unrelated dashboard countries",()=>{
  const question="Ahora haz una comparativa de estos paises con la tasa de desempleo desde 2015 hasta 2026";
  const plan=explicitDataPlan(question,context,fixture)!;
  expect(plan).toMatchObject({operation:"series",metric:"unemployment",frequency:"M",countries:["ITA","DEU","FRA"],from:"2015",to:"2026"});
  expect(executePlan(fixture,plan,"es").series.map(s=>s.key).sort()).toEqual(["DEU","FRA","ITA"]);
  const bad=emptyPlan({...plan,countries:["ITA","DEU","FRA","CHN","USA"]});
  expect(enforceCountryContext(bad,resolveCountryContext(question,context,fixture))?.countries).toEqual(["ITA","DEU","FRA"]);
 });
 it("replaces explicit new selections, adds/removes only on user request, keeps periods, and rejects more than five",()=>{
  expect(explicitDataPlan("Compara desempleo de China y Estados Unidos desde 2015",context,fixture)?.countries).toEqual(["CHN","USA"]);
  expect(explicitDataPlan("Añade China",context,fixture)).toMatchObject({countries:["ITA","DEU","FRA","CHN"],from:"2010",to:"2025"});
  expect(explicitDataPlan("Quita Francia",context,fixture)?.countries).toEqual(["ITA","DEU"]);
  expect(resolveCountryContext("Añade China Estados Unidos y España",context,fixture).tooMany).toBe(true);
  expect(resolveCountryContext("estos países",{...context,lastPlan:undefined,countries:[]},fixture).missingReference).toBe(true);
  expect(resolveCountryContext("¿Qué países del mundo tienen mayor desempleo?",context,fixture).countries).toBeNull();
 });
});
