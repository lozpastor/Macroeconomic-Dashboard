// Annual goods trade, HS2 chapters, by reporter with a published reference year.
// Eurostat Comext provides historical EU records in EUR; translated to USD using
// the ECB's observed annual-average USD/EUR rate. UN Comtrade records are native USD.
import { readFile,writeFile,readdir } from "node:fs/promises";
import { join } from "node:path";
const dir=new URL("../apps/web/public/data/",import.meta.url),file=new URL("trade-history.json",dir);
const data=JSON.parse(await readFile(new URL("gdp-dataset.json",dir),"utf8"));
let snap={updatedAt:"",records:{},cursor:0};
try{snap=JSON.parse(await readFile(file,"utf8"))}catch{}
const cache=process.env.MACRO_SOURCE_CACHE;
const usaCache=process.env.USA_TRADE_CACHE;
const extraCache=process.env.EXTRA_TRADE_CACHE;
const beaCache=process.env.USA_BEA_CACHE;const key=process.env.COMTRADE_API_KEY;
const maxYear=new Date().getUTCFullYear()-1, countries=new Map(data.countries.map(c=>[c.iso3,c]));
const by2=new Map(data.countries.map(c=>[c.iso2,c.iso3]));by2.set("EL","GRC");by2.set("UK","GBR");
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const cat=Object.fromEntries(Object.entries({food:range(1,24),fuels:[27],minerals:[25,26,...range(72,83)],chemicals:range(28,38),plastics:[39,40],wood:range(44,49),textiles:range(50,67),preciousMetals:[71],machinery:[84,85],transport:range(86,89),instruments:range(90,92),other:[...range(41,43),...range(68,70),...range(93,99)]}).flatMap(([k,codes])=>codes.map(c=>[String(c).padStart(2,"0"),k])));
async function request(url,headers={}){
 const r=await fetch(url,{headers,signal:AbortSignal.timeout(120000)});
 if(!r.ok){const e=Error("HTTP "+r.status);e.status=r.status;throw e;}return r;
}
function aggregate(rows){
 const categories={};let total=0;const seen=new Set();
 for(const [chapter,value] of rows){
  if(seen.has(chapter)||!cat[chapter]||!Number.isFinite(value)||value<0)continue;
  seen.add(chapter);const k=cat[chapter];categories[k]=(categories[k]??0)+value;total+=value;
 }
 if(!seen.size)return undefined;
 return {total:Math.round(total),categories:Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,Math.round(v)]))};
}
function store(iso,year,flows,source){
 if(!countries.has(iso)||year<2005||year>maxYear||!flows.exports&&!flows.imports)return;
 const existing=(snap.records[iso]??={})[year];
 // Native USD Comtrade wins. Preserve published flows on partial refresh.
 if(existing?.source==="UN Comtrade"&&source!=="UN Comtrade")return;
 snap.records[iso][year]={...(existing?.source===source?existing:{}),year:Number(year),source,...flows};
}
function parseComtrade(iso,year,code,d){
 if(d.error||!Array.isArray(d.data)||d.data.length>=500)return false;
 const rows=d.data.filter(r=>r.typeCode==="C"&&r.freqCode==="A"&&r.reporterCode===code&&String(r.period)===String(year)&&r.partnerCode===0&&r.partner2Code===0&&r.customsCode==="C00"&&r.motCode===0&&r.classificationSearchCode==="HS");
 const exports=aggregate(rows.filter(r=>r.flowCode==="X").map(r=>[r.cmdCode,r.primaryValue])),imports=aggregate(rows.filter(r=>r.flowCode==="M").map(r=>[r.cmdCode,r.primaryValue]));
 if(exports||imports)store(iso,year,{...(exports?{exports}:{}),...(imports?{imports}:{})},"UN Comtrade");
 return !!(exports&&imports);
}
function parseEuro(d,fx){
 if(!d.value||!d.id)return;
 const dims=d.id.map(k=>Object.entries(d.dimension[k].category.index).sort((a,b)=>a[1]-b[1]).map(([code])=>code));
 const grouped={};
 for(const [idx,v] of Object.entries(d.value)){
  let n=Number(idx),coords=[];for(let i=d.size.length-1;i>=0;i--){coords[i]=n%d.size[i];n=Math.floor(n/d.size[i]);}
  const get=k=>dims[d.id.indexOf(k)]?.[coords[d.id.indexOf(k)]];
  const iso=by2.get(get("reporter")),year=get("time"),chapter=get("product"),flow=get("flow")==="1"?"imports":get("flow")==="2"?"exports":null;
  if(!iso||!flow||!fx[year]||!Number.isFinite(v))continue;
  (((grouped[iso]??={})[year]??={})[flow]??=[]).push([chapter,v*fx[year]]);
 }
 for(const [iso,h] of Object.entries(grouped))for(const [year,f] of Object.entries(h)){
  const exports=aggregate(f.exports??[]),imports=aggregate(f.imports??[]);
  store(iso,year,{...(exports?{exports}:{}),...(imports?{imports}:{})},"Eurostat Comext");
 }
}
const fxUrl="https://data-api.ecb.europa.eu/service/data/EXR/A.USD.EUR.SP00.A?startPeriod=2005&format=csvdata";
function fxParse(csv){const [h,...rows]=csv.trim().split(/\r?\n/),cols=h.split(","),p=cols.indexOf("TIME_PERIOD"),v=cols.indexOf("OBS_VALUE");return Object.fromEntries(rows.map(r=>r.split(",")).filter(r=>r[p]&&Number(r[v])>0).map(r=>[r[p],Number(r[v])]));}
const reporters=usaCache?{results:[]}:cache?JSON.parse(await readFile(join(cache,"comreporters.json"),"utf8")):await request("https://comtradeapi.un.org/files/v1/app/reference/Reporters.json").then(r=>r.json()).catch(()=>({results:[]}));
const map=new Map(reporters.results.filter(r=>r.reporterCodeIsoAlpha3&&!r.isGroup&&!r.entryExpiredDate).map(r=>[r.reporterCodeIsoAlpha3,r.reporterCode]));
try{
 if(!usaCache){
 const fx=fxParse(cache?await readFile(join(cache,"fxannual.json"),"utf8"):await request(fxUrl).then(r=>r.text()));
 if(cache){
   for(const name of (await readdir(cache)).filter(n=>n.startsWith("eu_trade_")&&n.endsWith(".json")))parseEuro(JSON.parse(await readFile(join(cache,name),"utf8")),fx);
 }else{
   const eu="AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK GB".split(" ");
   const products=range(1,99).map(n=>"&product="+String(n).padStart(2,"0")).join("");
   // Refresh the latest completed year on normal runs; initial historical import is persistent.
   const start=Object.keys(snap.records).length?maxYear-1:2005;
   for(let i=0;i<eu.length;i+=4){
    const query="https://ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data/DS-045409?lang=en&freq=A&partner=WORLD&indicators=VALUE_IN_EUROS&sinceTimePeriod="+start+"&untilTimePeriod="+maxYear+products+eu.slice(i,i+4).map(c=>"&reporter="+c).join("");
    try{parseEuro(await request(query).then(r=>r.json()),fx)}catch(e){console.warn("Comext batch",e.message)}
   }
 }
 }
}catch(e){console.warn("Comext unavailable",e.message)}
// BEA national accounts via FRED: annual goods AND services, nominal USD.
async function beaSeries(id){
 const csv=beaCache?await readFile(join(beaCache,id+".csv"),"utf8"):await request("https://fred.stlouisfed.org/graph/fredgraph.csv?id="+id).then(r=>r.text());
 const [header,...lines]=csv.trim().split(/\r?\n/);
 if(header!=="observation_date,"+id&&header!=="DATE,"+id)throw Error("Invalid FRED response "+id);
 return Object.fromEntries(lines.map(l=>l.split(",")).filter(([p,v])=>/^\d{4}-01-01$/.test(p)&&v&&Number.isFinite(Number(v))).map(([p,v])=>[p.slice(0,4),Number(v)*1e9]));
}
try{
 const [e,i,g]=await Promise.all(["EXPGSA","IMPGSA","GDPA"].map(beaSeries));
 const h=((snap.totals??={}).USA??={});
 for(const [p,ex] of Object.entries(e)){
  if(Number(p)<2005||Number(p)>maxYear||!Number.isFinite(i[p])||!(g[p]>0))continue;
  h[p]={exports:ex,imports:i[p],expShare:100*ex/g[p],impShare:100*i[p]/g[p],balShare:100*(ex-i[p])/g[p]};
 }
 console.log("BEA US annual trade",Object.keys(h).length);
}catch(e){console.warn("BEA US trade unavailable",e.message)}
// Eurostat national accounts: compatible goods AND services, not Comext goods.
try{
 const totalsUrl="https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nama_10_gdp?lang=en&freq=A&unit=CP_MEUR&na_item=P6&na_item=P7&na_item=B1GQ&sinceTimePeriod=2005";
 const [d,fx]=await Promise.all([
  process.env.EU_TRADE_TOTALS_CACHE?readFile(process.env.EU_TRADE_TOTALS_CACHE,"utf8").then(JSON.parse):request(totalsUrl).then(r=>r.json()),
  process.env.EU_FX_CACHE?readFile(process.env.EU_FX_CACHE,"utf8").then(fxParse):request(fxUrl).then(r=>r.text()).then(fxParse)
 ]);
 if(!d.value||!d.id)throw Error("Invalid Eurostat national accounts");
 const dims=d.id.map(k=>Object.entries(d.dimension[k].category.index).sort((a,b)=>a[1]-b[1]).map(([code])=>code));
 const grouped={};
 for(const [idx,v] of Object.entries(d.value)){
  let n=Number(idx),coords=[];for(let i=d.size.length-1;i>=0;i--){coords[i]=n%d.size[i];n=Math.floor(n/d.size[i]);}
  const get=k=>dims[d.id.indexOf(k)]?.[coords[d.id.indexOf(k)]];
  const iso=by2.get(get("geo")),year=get("time"),item=get("na_item");
  if(!iso||iso==="USA"||year<2005||year>maxYear||!fx[year]||!Number.isFinite(v))continue;
  ((grouped[iso]??={})[year]??={})[item]=v;
 }
 let count=0;
 for(const [iso,h] of Object.entries(grouped))for(const [year,v] of Object.entries(h)){
  if(!(v.B1GQ>0)||!Number.isFinite(v.P6)||!Number.isFinite(v.P7))continue;
  ((snap.totals??={})[iso]??={})[year]={exports:Math.round(v.P6*1e6*fx[year]),imports:Math.round(v.P7*1e6*fx[year]),expShare:100*v.P6/v.B1GQ,impShare:100*v.P7/v.B1GQ,balShare:100*(v.P6-v.P7)/v.B1GQ};count++;
 }
 console.log("Eurostat annual trade observations",count);
}catch(e){console.warn("Eurostat annual trade unavailable",e.message)}
if(usaCache){
 for(const f of (await readdir(usaCache)).filter(f=>/^USA-\d{4}\.json$/.test(f))){
  const y=Number(f.slice(4,8));parseComtrade("USA",y,842,JSON.parse(await readFile(join(usaCache,f),"utf8")));
 }
 if(extraCache){
  for(const f of (await readdir(extraCache)).filter(f=>/^[A-Z]{3}-\d{4}\.json$/.test(f))){
   const [iso,year]=f.replace(".json","").split("-"),d=JSON.parse(await readFile(join(extraCache,f),"utf8"));
   const code={CHN:156,JPN:392,GBR:826,CAN:124,MEX:484,IND:699,BRA:76,AUS:36,KOR:410}[iso];
   if(code)parseComtrade(iso,Number(year),code,d);
  }
 }
}else if(cache){
 for(const f of await readdir(join(cache,"trade"))){
  const [iso,year]=f.replace(".json","").split("-");
  try{parseComtrade(iso,Number(year),map.get(iso),JSON.parse(await readFile(join(cache,"trade",f),"utf8")))}catch{}
 }
}else{
 // Bounded round-robin: recent years first across every reporter, then older.
 // Each attempt advances the cursor, except on rate limits; missing years are
 // revisited when the queue cycles. A registered free key increases the budget.
 const tasks=[];for(let year=maxYear;year>=2005;year--)for(const c of data.countries)if(map.has(c.iso3))tasks.push([c.iso3,year,map.get(c.iso3)]);
 const budget=Math.min(Number(process.env.COMTRADE_REQUEST_BUDGET)||(key?350:25),key?450:50);
 let attempts=0,scanned=0,limited=false;
 async function fetchYear(iso,year,code){
  const endpoint=key?"https://comtradeapi.un.org/data/v1/get/C/A/HS":"https://comtradeapi.un.org/public/v1/preview/C/A/HS";
  const url=endpoint+"?reporterCode="+code+"&period="+year+"&flowCode=X,M&cmdCode=AG2&partnerCode=0&partner2Code=0&motCode=0&customsCode=C00&maxRecords=500";
  attempts++;
  try{parseComtrade(iso,year,code,await request(url,key?{"Ocp-Apim-Subscription-Key":key}:{}).then(r=>r.json()));}
  catch(e){console.warn(iso,year,e.message);if(e.status===429)limited=true;}
  await new Promise(r=>setTimeout(r,key?300:1500));
 }
 // Always check latest US releases/revisions, then fill its older gaps first.
 const usYears=[maxYear,maxYear-1,...range(2005,maxYear-2).reverse().filter(y=>!snap.records.USA?.[y]?.exports||!snap.records.USA?.[y]?.imports)];
 for(const year of usYears){if(limited||attempts>=Math.max(1,Math.floor(budget/2)))break;await fetchYear("USA",year,842);}
 // Give economies without any published two-flow breakdown a dedicated share
 // of the daily budget. The stable queue visits recent years across every
 // reporter before retrying unavailable observations, without starving history.
 const coverageTasks=tasks.filter(([,year])=>year>=maxYear-2);
 const hasBoth=r=>Object.keys(r?.exports?.categories??{}).length>0&&Object.keys(r?.imports?.categories??{}).length>0;
 const hasCoverage=iso=>hasBoth(countries.get(iso)?.trade)||Object.values(snap.records[iso]??{}).some(hasBoth);
 const coverageLimit=attempts+Math.ceil((budget-attempts)*0.7);
 let coverageScanned=0;
 while(!limited&&coverageTasks.length&&coverageScanned<coverageTasks.length&&attempts<coverageLimit){
  const pos=(snap.coverageCursor??0)%coverageTasks.length,[iso,year,code]=coverageTasks[pos];coverageScanned++;
  if(iso==="USA"||hasCoverage(iso)){snap.coverageCursor=pos+1;continue;}
  await fetchYear(iso,year,code);
  if(!limited)snap.coverageCursor=pos+1;
 }
 while(!limited&&tasks.length&&scanned<tasks.length&&attempts<budget){
  const pos=(snap.cursor??0)%tasks.length,[iso,year,code]=tasks[pos];scanned++;
  const r=snap.records[iso]?.[year];
  // Recent records are revisited on each complete round, so revisions are picked up.
  if(iso==="USA"||year<maxYear-1&&r?.exports&&r?.imports&&r.source==="UN Comtrade"){snap.cursor=pos+1;continue;}
  await fetchYear(iso,year,code);
  if(!limited)snap.cursor=pos+1;
 }
 console.log("Comtrade requests",attempts,"cursor",snap.cursor,"coverage cursor",snap.coverageCursor??0);
}
snap.updatedAt=new Date().toISOString().slice(0,10);
if(Object.keys(snap.records).length)await writeFile(file,JSON.stringify(snap)+"\n");
console.log("Trade history reporter-years",Object.values(snap.records).reduce((n,h)=>n+Object.keys(h).length,0));
