import {describe,expect,it} from "vitest";
import {buildInsights,isInsightRequest,selectInsightFacts} from "./assistant-insights";
import {emptyPlan,type ResultSeries} from "./assistant-contract";
import type {AnalysisResult} from "./assistant-engine";
const source={name:"OECD",url:"https://oecd.org"};
const series=(key:string,name:string,values:Record<string,number>):ResultSeries=>({key,name,points:Object.entries(values).map(([period,value])=>({period,value,source}))});
const result:AnalysisResult={plan:emptyPlan({metric:"unemployment",frequency:"M",countries:["ITA","DEU","FRA"],from:"2015",to:"2026"}),series:[series("ITA","Italia",{"2015-01":12,"2020-01":10,"2025-01":6,"2026-01":5}),series("DEU","Alemania",{"2015-01":5,"2020-01":3,"2025-01":4}),series("FRA","Francia",{"2015-01":10,"2020-01":8,"2025-01":7})],rows:[],calendar:[],missing:[],observations:10,firstObserved:false};
describe("Chart insights use only actual, aligned observations",()=>{
 it("describes latest common period, change in percentage points and convergence",()=>{
  const r=buildInsights(result,"es");
  expect(r.facts.find(f=>f.id==="common_latest")!.text).toContain("2025-01");
  expect(r.facts.find(f=>f.id==="common_latest")!.text).toContain("Francia");
  expect(r.facts.find(f=>f.id==="unemployment_decline")!.text).toContain("Italia");
  expect(r.facts.find(f=>f.id==="unemployment_decline")!.text).toContain("-6 pp");
  expect(r.facts.find(f=>f.id==="common_gap")!.text).toContain("se redujo");
  expect(r.summary).toHaveLength(3);
  expect(r.coverage).toContain("No se pueden demostrar causas");
 });
 it("analyzes a requested year without inventing periods or comparing different dates",()=>{
  const r=buildInsights(result,"es","¿Qué pasó en 2020?");
  expect(r.facts.find(f=>f.id==="common_latest")!.text).toContain("2020-01");
  expect(r.facts.find(f=>f.id==="common_change")).toBeUndefined();
  expect(buildInsights(result,"es","Analiza 2018").facts).toHaveLength(0);
  const disjoint={...result,series:[series("ITA","Italia",{"2025-01":6}),series("DEU","Alemania",{"2025-02":4})]};
  expect(buildInsights(disjoint,"es").facts.find(f=>f.id==="no_common")).toBeDefined();
 });
 it("picks relevant insights and arithmetic means without using the model",()=>{
  expect(isInsightRequest("Qué insights se pueden sacar de la gráfica?")).toBe(true);
  expect(isInsightRequest("Ahora haz una comparativa de estos paises con la tasa de desempleo desde 2015 hasta 2026")).toBe(false);
  const report=buildInsights(result,"es");
  expect(selectInsightFacts(report,"¿Cuál es la media?")[0].group).toBe("average");
  expect(selectInsightFacts(report,"¿Cuál es la diferencia?")[0].group).toBe("gap");
 });
});
