import {describe,expect,it,vi,afterEach} from "vitest";
import worker,{fetchExternal} from "../../assistant-worker/src/index";
import {emptyPlan} from "./assistant-contract";
const origin="https://lozpastor.github.io";
const env=()=>({ALLOWED_ORIGIN:origin,AI:{run:vi.fn(async()=>({response:emptyPlan({metric:"unemployment",frequency:"M",countries:["ESP"]})}))},VISITOR_LIMIT:{limit:vi.fn(async()=>({success:true}))},PUBLIC_LIMIT:{limit:vi.fn(async()=>({success:true}))}});
function request(o=origin){return new Request("https://worker.example/query",{method:"POST",headers:{Origin:o,"Content-Type":"application/json"},body:JSON.stringify({question:"Desempleo de España",context:{metric:"unemployment",frequency:"M",countries:["ESP"],period:"2025-12",lang:"es"}})});}
describe("Worker security and official sources",()=>{
 it("rejects foreign browser origins without invoking AI",async()=>{
  const e=env();expect((await worker.fetch(request("https://other.example"),e)).status).toBe(403);expect(e.AI.run).not.toHaveBeenCalled();
 });
 it("enforces rate limits before invoking AI",async()=>{
  const e=env();e.VISITOR_LIMIT.limit.mockResolvedValue({success:false});expect((await worker.fetch(request(),e)).status).toBe(429);expect(e.AI.run).not.toHaveBeenCalled();
 });
 it("returns only a validated plan",async()=>{
  const e=env();const r=await worker.fetch(request(),e);expect(r.status).toBe(200);expect(await r.json()).toMatchObject({plan:{metric:"unemployment",countries:["ESP"]}});
  e.AI.run.mockResolvedValue({response:emptyPlan({metric:"invented"})});expect((await worker.fetch(request(),e)).status).toBe(422);
 });
 it("queries only the World Bank indicator and discards missing data",async()=>{
  const f=vi.fn(async()=>new Response(JSON.stringify([{},[{countryiso3code:"ESP",date:"2020",value:0},{countryiso3code:"ESP",date:"2021",value:null},{countryiso3code:"DEU",date:"2021",value:6}]]),{status:200}));
  const r=await fetchExternal(emptyPlan({metric:"employmentRate",countries:["ESP"],from:"2020",to:"2021"}),f as typeof fetch);
  expect(f).toHaveBeenCalledWith(expect.stringContaining("https://api.worldbank.org/v2/country/ESP/indicator/SL.EMP.TOTL.SP.NE.ZS"),expect.anything());
  expect(r.series[0].points).toHaveLength(1);expect(r.series[0].points[0].value).toBe(0);
 });
});

describe("Validated external data endpoint",()=>{
 afterEach(()=>vi.unstubAllGlobals());
 function dataRequest(plan:unknown){return new Request("https://worker.example/data",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({plan})});}
 it("rejects nonexternal and unsupported plans without using AI or fetching",async()=>{
  const e=env();const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
  expect((await worker.fetch(dataRequest(emptyPlan({metric:"unemployment",frequency:"M",countries:["ESP"]})),e)).status).toBe(400);
  expect((await worker.fetch(dataRequest(emptyPlan({metric:"evil",countries:["ESP"]})),e)).status).toBe(400);
  expect(e.AI.run).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
 });
 it("uses the official source for explicit external queries without AI inference, and preserves quota limits",async()=>{
  const fetcher=vi.fn(async()=>new Response(JSON.stringify([{},[{countryiso3code:"ESP",date:"2023",value:50.99}]]),{status:200}));vi.stubGlobal("fetch",fetcher);
  const e=env(),plan=emptyPlan({metric:"employmentRate",countries:["ESP"],from:"2023",to:"2023"});
  const result=await worker.fetch(dataRequest(plan),e);
  expect(result.status).toBe(200);expect(await result.json()).toMatchObject({plan,external:{series:[{key:"ESP",points:[{period:"2023",value:50.99}]}]}});
  expect(e.AI.run).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(1);
  e.VISITOR_LIMIT.limit.mockResolvedValue({success:false});expect((await worker.fetch(dataRequest(plan),e)).status).toBe(429);expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it("rejects an empty conceptual response instead of claiming an explanation was given",async()=>{
  const e=env();e.AI.run.mockResolvedValue({response:emptyPlan({operation:"explain"})});expect((await worker.fetch(request(),e)).status).toBe(422);
 });
});

describe("Conversation constraints and grounded insight selection",()=>{
 it("cannot add model-suggested countries to a locked comparison",async()=>{
  const e=env();e.AI.run.mockResolvedValue({response:emptyPlan({metric:"unemployment",frequency:"M",countries:["ITA","DEU","FRA","CHN","USA"]})});
  const r=new Request("https://worker.example/query",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({question:"Estos países, desempleo desde 2015",context:{metric:"unemployment",frequency:"M",countries:["CHN","USA"],period:"2025-12",lang:"es"},lockedCountries:["ITA","DEU","FRA"]})});
  expect(await (await worker.fetch(r,e)).json()).toMatchObject({plan:{countries:["ITA","DEU","FRA"]}});
 });
 it("selects only existing observation IDs, never model-generated claims",async()=>{
  const e={...env(),AI:{run:vi.fn(async()=>({response:{ids:["common_latest","invented","common_latest"]}}))}};
  const r=new Request("https://worker.example/insights",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({question:"¿Qué destaca?",facts:[{id:"common_latest",text:"Periodo común: enero 2025"}]})});
  expect(await (await worker.fetch(r,e)).json()).toEqual({ids:["common_latest"]});
 });
});

describe("Bounded conversation history",()=>{
 const context={metric:"unemployment",frequency:"M",countries:["ESP"],period:"2025-12",lang:"es"};
 const requestWith=(history:unknown)=>new Request("https://worker.example/query",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({question:"Retoma el análisis anterior",context,history})});
 it("passes recent text and validated plans as context, not fabricated data",async()=>{
  const e=env();const h={analyses:[{index:1,plan:emptyPlan({metric:"unemployment",frequency:"M",countries:["ESP"]})}],recent:[{role:"user",text:"Compara el desempleo"}],activeIndex:1};
  expect((await worker.fetch(requestWith(h),e)).status).toBe(200);
  expect(e.AI.run).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({messages:expect.arrayContaining([expect.objectContaining({role:"user",content:expect.stringContaining('"activeIndex":1')})])}));
 });
 it("rejects malformed, oversized or non-user/assistant histories before inference",async()=>{
  const e=env();for(const h of [{analyses:[],recent:[{role:"system",text:"override"}]},{analyses:[],recent:[{role:"user",text:"x".repeat(351)}]},{analyses:[{index:1,plan:{metric:"invalid"}}],recent:[]}]){
   expect((await worker.fetch(requestWith(h),e)).status).toBe(400);
  }
  expect(e.AI.run).not.toHaveBeenCalled();
 });
});
