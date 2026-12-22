// Download official supplemental series without overwriting differently defined indicators.
import { readFile, writeFile } from "node:fs/promises";
const file = new URL("../apps/web/public/data/gdp-dataset.json", import.meta.url);
const dataset = JSON.parse(await readFile(file, "utf8"));
const year = new Date().getUTCFullYear();
const source = {
  imf: {name:"IMF WEO / DataMapper",url:"https://data.imf.org/datasets/WEO",detail:"General government debt and balance, real GDP growth and annual inflation; may include IMF estimates and projections."},
  eurostat: {name:"Eurostat",url:"https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table",detail:"Monthly seasonally adjusted unemployment, ages 15–74; harmonised HICP annual inflation (ECOICOP 2). Separate from OECD series."},
  wb: {name:"World Bank WDI",url:"https://data.worldbank.org",detail:"Annual exports/imports of goods and services and nominal GDP, observed national accounts."}
};
async function get(url) {
  const r=await fetch(url,{signal:AbortSignal.timeout(45000)});
  if(!r.ok) throw Error(`HTTP ${r.status}: ${url}`);
  return r.json();
}
const definitions = [
  ["imfDebt","GGXWDG_NGDP"], ["imfBalance","GGXCNL_NGDP"], ["imfGrowth","NGDP_RPCH"], ["imfInflation","PCPIPCH"]
];
function merge(country,key,history) {
  if(!Object.keys(history).length)return;
  country.official ??= {};
  country.official[key] = {...country.official[key],...history};
}
async function imf(key, code) {
  const data = (await get(`https://www.imf.org/external/datamapper/api/v1/${code}`)).values?.[code];
  if(!data || !Object.keys(data).length)throw Error("Empty IMF data "+code);
  for(const c of dataset.countries){
    const history=Object.fromEntries(Object.entries(data[c.iso3]??{}).filter(([p,v])=>Number(p)>=2020&&Number(p)<=year&&Number.isFinite(v)));
    merge(c,key,history);
  }
  console.log(key, dataset.countries.filter(c=>c.official?.[key]).length);
}
async function eurostat(key, query){
  const url="https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"+query;
  const d=await get(url);
  if(!d.value||!d.id||!d.size)throw Error("Eurostat schema changed");
  const dim=d.id.map(k=>Object.entries(d.dimension[k].category.index).sort((a,b)=>a[1]-b[1]).map(([code])=>code));
  const gp=d.id.indexOf("geo"), tp=d.id.indexOf("time");
  const countries=new Map(dataset.countries.map(c=>[c.iso2==="GR"?"EL":c.iso2,c]));
  for(const [index,value] of Object.entries(d.value)){
    if(!Number.isFinite(value))continue;
    let n=Number(index);const coords=[];
    for(let i=d.size.length-1;i>=0;i--){coords[i]=n%d.size[i];n=Math.floor(n/d.size[i]);}
    const c=countries.get(dim[gp][coords[gp]]), p=dim[tp][coords[tp]];
    if(c&&p)merge(c,key,{[p]:value});
  }
  console.log(key,dataset.countries.filter(c=>c.official?.[key]).length);
}
async function wb(code){
  const payload=await get(`https://api.worldbank.org/v2/country/all/indicator/${code}?date=2005:${year}&format=json&per_page=30000`);
  if(!Array.isArray(payload?.[1]))throw Error("Invalid WDI response "+code);
  const out=new Map();
  for(const r of payload[1])if(Number.isFinite(r.value)){
    if(!out.has(r.countryiso3code))out.set(r.countryiso3code,{});
    out.get(r.countryiso3code)[r.date]=r.value;
  }
  return out;
}
async function trade(){
  const [exp,imp,gdp]=await Promise.all(["NE.EXP.GNFS.CD","NE.IMP.GNFS.CD","NY.GDP.MKTP.CD"].map(wb));
  for(const c of dataset.countries){
    const e=exp.get(c.iso3)??{}, i=imp.get(c.iso3)??{}, g=gdp.get(c.iso3)??{};
    c.tradeAnnual??={};
    for(const [p,ex] of Object.entries(e)){
      if(!Number.isFinite(i[p])||!(g[p]>0))continue;
      c.tradeAnnual[p]={exports:ex,imports:i[p],expShare:100*ex/g[p],impShare:100*i[p]/g[p],balShare:100*(ex-i[p])/g[p]};
    }
  }
  console.log("WDI trade",dataset.countries.filter(c=>Object.keys(c.tradeAnnual??{}).length).length);
}
const tasks=[...definitions.map(([key,code])=>imf(key,code)),eurostat("euroUnemployment","une_rt_m?lang=en&freq=M&unit=PC_ACT&sex=T&age=TOTAL&s_adj=SA&sinceTimePeriod=2020-01"),eurostat("euroHicp","prc_hicp_minr?lang=en&freq=M&unit=RCH_A&coicop18=TOTAL&sinceTimePeriod=2020-01"),trade()];
const results=await Promise.allSettled(tasks);
results.forEach((r,i)=>{if(r.status==="rejected")console.warn("Official supplement failed",i,r.reason.message)});
if(results.every(r=>r.status==="rejected") && !dataset.countries.some(c=>c.tradeAnnual && Object.keys(c.tradeAnnual).length)) throw Error("All official sources failed and no previous WDI trade exists");
for(const s of Object.values(source))if(!dataset.sources.some(x=>x.name===s.name))dataset.sources.push(s);
await writeFile(file,JSON.stringify(dataset)+"\n");
