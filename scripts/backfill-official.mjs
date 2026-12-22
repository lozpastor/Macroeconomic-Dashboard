// Official observed backfill, independently refreshed. Cache option is for reproducible imports
// of raw responses downloaded from these exact endpoints; never fills with projections.
import { readFile,writeFile } from "node:fs/promises";
import { join } from "node:path";
const file=new URL("../apps/web/public/data/official-backfill.json",import.meta.url);
const base=JSON.parse(await readFile(new URL("../apps/web/public/data/gdp-dataset.json",import.meta.url),"utf8"));
let snap={updatedAt:"",series:{},sources:{}};
try{snap=JSON.parse(await readFile(file,"utf8"))}catch{}
const cache=process.env.MACRO_SOURCE_CACHE, current=new Date().toISOString().slice(0,10),lastYear=Number(current.slice(0,4))-1;
const countries=new Map(base.countries.map(c=>[c.iso3,c]));
const by2=new Map(base.countries.map(c=>[c.iso2,c.iso3]));by2.set("EL","GRC");by2.set("UK","GBR");
const euro="https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/";
const wb="https://api.worldbank.org/v2/country/all/indicator/";
const source=(name,url)=>({name,url});
async function raw(key,url,headers={},asText=false){
 const text=cache?await readFile(join(cache,key+".json"),"utf8"):await fetch(url,{headers,signal:AbortSignal.timeout(90000)}).then(async r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.text()});
 return asText?text:JSON.parse(text);
}
const sourceDefs={};
function add(metric,freq,iso,p,v,src,all=false){
 if(!countries.has(iso)||!Number.isFinite(v)||!/^\d{4}(?:-Q[1-4]|-(?:0[1-9]|1[0-2]))?$/.test(p)||Number(p.slice(0,4))<2005||Number(p.slice(0,4))>Number(current.slice(0,4)))return;
 if(freq==="A"&&Number(p)>lastYear)return;
 if(freq==="M"&&p>current.slice(0,7))return;
 if(!all&&(Number.isFinite(countries.get(iso).series?.[metric]?.[freq]?.[p])||Number.isFinite(countries.get(iso).official?.[metric]?.[p])))return;
 const series=(snap.series[metric+":"+freq]??={}),hist=(series[iso]??={});
 (hist[src]??={})[p]=Math.round(v*10000)/10000;
}
async function eurostat(key,metric,freq,query,all=false){
 const id=query.split("?")[0],src="EU-"+id;
 sourceDefs[src]=source("Eurostat · "+id,"https://ec.europa.eu/eurostat/databrowser/view/"+id+"/default/table");
 const d=await raw(key,euro+query);
 if(!d.value||!Object.keys(d.value).length)throw Error("Empty "+key);
 const dims=d.id.map(k=>Object.entries(d.dimension[k].category.index).sort((a,b)=>a[1]-b[1]).map(([code])=>code));
 const gi=d.id.indexOf("geo"),ti=d.id.indexOf("time"); let n=0;
 for(const [index,v] of Object.entries(d.value)){
  let i=Number(index),c=[];for(let j=d.size.length-1;j>=0;j--){c[j]=i%d.size[j];i=Math.floor(i/d.size[j]);}
  const iso=by2.get(dims[gi][c[gi]]),p=dims[ti][c[ti]];
  if(iso&&p&&Number.isFinite(v)){add(metric,freq,iso,p,v,src,all);n++}
 }
 console.log(key,n);
}
async function gdd(){
 const src="IMF-GDD";sourceDefs[src]=source("FMI · Global Debt Database","https://www.imf.org/external/datamapper/GG_DEBT_GDP@GDD");
 const d=(await raw("imf","https://www.imf.org/external/datamapper/api/v1/GG_DEBT_GDP")).values?.GG_DEBT_GDP;
 if(!d)throw Error("Missing GDD");
 for(const [iso,h] of Object.entries(d))for(const [p,v] of Object.entries(h))add("publicDebt","A",iso,p,v,src,true);
}
async function qpsd(){
 const src="WB-QPSD";sourceDefs[src]=source("Banco Mundial · Quarterly Public Sector Debt","https://databank.worldbank.org/source/quarterly-public-sector-debt");
 const d=await raw("qpsd",wb+"DP.DOD.DECT.CR.GG.Z1?source=20&date=2005Q1:"+current.slice(0,4)+"Q4&format=json&per_page=30000");
 if(!Array.isArray(d?.[1]))throw Error("Empty QPSD");
 for(const x of d[1])if(Number.isFinite(x.value)&&x.obs_status!=="F"){
  const p=x.date.replace("Q","-Q");add("publicDebt","Q",x.countryiso3code,p,x.value,src,true);
  if(p.endsWith("-Q4"))add("publicDebt","A",x.countryiso3code,p.slice(0,4),x.value,src,true);
 }
}
async function bis(){
 const src="BIS";sourceDefs[src]=source("BIS · National CPI","https://data.bis.org/topics/CPI");
 const d=await raw("cpi","https://stats.bis.org/api/v1/data/BIS,WS_LONG_CPI,1.0/M..771?startPeriod=2005-01&format=csv",{"Accept":"application/vnd.sdmx.data+csv;version=1.0.0"},true);
 const [header,...lines]=d.trim().split(/\r?\n/);const ix=Object.fromEntries(header.split(",").map((k,i)=>[k,i]));
 if(ix.OBS_VALUE==null||ix.TIME_PERIOD==null)throw Error("Invalid BIS headers");
 for(const line of lines){const v=line.split(",");if(v[ix.FREQ]==="M"&&v[ix.UNIT_MEASURE]==="771"&&v[ix.OBS_VALUE]?.trim())add("cpi","M",by2.get(v[ix.REF_AREA]),v[ix.TIME_PERIOD],Number(v[ix.OBS_VALUE]),src);}
}
async function oecd(key,metric,code){
 const src="OECD-2018";sourceDefs[src]=source("OECD · COICOP 2018","https://data-explorer.oecd.org/vis?df%5Bag%5D=OECD.SDD.TPS&df%5Bid%5D=DSD_PRICES_COICOP2018%40DF_PRICES_C2018_ALL");
 const url="https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL,1.0/.M.N.CPI.PA."+code+".N.GY?startPeriod=2005-01&dimensionAtObservation=AllDimensions";
 const d=(await raw(key,url,{"Accept":"application/vnd.sdmx.data+json; charset=utf-8"})).data;
 const dims=d.structures[0].dimensions.observation,ix=Object.fromEntries(dims.map((dim,i)=>[dim.id,i]));
 for(const [k,r] of Object.entries(d.dataSets[0].observations)){const indexes=k.split(":").map(Number),get=id=>dims[ix[id]]?.values[indexes[ix[id]]]?.id;
 if(get("FREQ")==="M"&&get("METHODOLOGY")==="N"&&get("MEASURE")==="CPI"&&get("UNIT_MEASURE")==="PA"&&get("EXPENDITURE")===code&&get("ADJUSTMENT")==="N"&&get("TRANSFORMATION")==="GY")add(metric,"M",get("REF_AREA"),get("TIME_PERIOD"),r[0],src);}
}
async function gem(key,metric,freq,code,change=true){
 const src="WB-GEM-"+code;sourceDefs[src]=source("Banco Mundial · GEM "+code,"https://databank.worldbank.org/source/global-economic-monitor-(gem)");
 const range=freq==="Q"?"2004Q1:"+current.slice(0,4)+"Q4":"2004M01:"+current.slice(0,4)+"M12";
 const d=await raw(key,wb+code+"?source=15&date="+range+"&format=json&per_page=30000");
 if(!Array.isArray(d?.[1]))throw Error("Invalid GEM");
 const rows=[...d[1]];for(let page=2;page<=d[0].pages;page++){const extra=await raw(key+"_"+page,wb+code+"?source=15&date="+range+"&format=json&per_page=30000&page="+page);if(!Array.isArray(extra?.[1]))throw Error("Invalid GEM page");rows.push(...extra[1]);}
 const grouped={};for(const r of rows)if(Number.isFinite(r.value))(grouped[r.countryiso3code||r.country?.id]??={})[r.date]=r.value;
 for(const [iso,h] of Object.entries(grouped))for(const [p,v] of Object.entries(h)){
  const prev=h[String(Number(p.slice(0,4))-1)+p.slice(4)];
  const val=change?(prev>0?100*(v/prev-1):NaN):v;
  add(metric,freq,iso,p.replace("Q","-Q").replace("M","-"),val,src);
 }
}
const tasks=[
 eurostat("debt","publicDebt","A","gov_10dd_edpt1?lang=en&freq=A&unit=PC_GDP&sector=S13&na_item=GD&sinceTimePeriod=2005",true),
 eurostat("deficit","deficit","A","gov_10dd_edpt1?lang=en&freq=A&unit=PC_GDP&sector=S13&na_item=B9&sinceTimePeriod=2005",true),
 eurostat("debtq","publicDebt","Q","gov_10q_ggdebt?lang=en&freq=Q&unit=PC_GDP&sector=S13&na_item=GD&sinceTimePeriod=2005-Q1",true),
 eurostat("gdpq","gdp","Q","namq_10_gdp?lang=en&freq=Q&unit=CLV_PCH_SM&na_item=B1GQ&s_adj=SCA&sinceTimePeriod=2005-Q1"),
 eurostat("industrial","industrial","M","sts_inpr_m?lang=en&freq=M&unit=PCH_SM&indic_bt=PRD&nace_r2=B-D&s_adj=CA&sinceTimePeriod=2005-01"),
 eurostat("retailCA","retail","M","sts_trtu_m?lang=en&freq=M&unit=PCH_SM&indic_bt=VOL_SLS&nace_r2=G47&s_adj=CA&sinceTimePeriod=2005-01"),
 eurostat("bonds","bondYield","M","irt_lt_mcby_m?lang=en&freq=M&sinceTimePeriod=2005-01"),
 eurostat("unemp","euroUnemployment","M","une_rt_m?lang=en&freq=M&unit=PC_ACT&sex=T&age=TOTAL&s_adj=SA&sinceTimePeriod=2005-01"),
 eurostat("hicp","euroHicp","M","prc_hicp_minr?lang=en&freq=M&unit=RCH_A&coicop18=TOTAL&sinceTimePeriod=2005-01"),
 gdd(),qpsd(),bis(),oecd("cpiOECD","cpi","_T"),oecd("coreOECD","cpiCore","_TXCP01_NRG"),
 gem("gem_ind","industrial","M","IPTOTSAKD"),gem("gem_retail","retail","M","RETSALESSA"),gem("gem_cpi","cpi","M","CPTOTNSXN"),gem("gem_gdp","gdp","Q","NYGDPMKTPSAKD"),
 gem("gem_unemployment","gemUnemployment","M","UNEMPSA_",false)
];
const results=await Promise.allSettled(tasks);
results.forEach((r,i)=>{if(r.status==="rejected")console.warn("Backfill source",i,r.reason.message)});
if(!Object.keys(snap.series).length)throw Error("No official backfill data");
snap.sources={...snap.sources,...sourceDefs};snap.updatedAt=current;
await writeFile(file,JSON.stringify(snap)+"\n");
console.log("Backfill entries",Object.values(snap.series).reduce((n,c)=>n+Object.values(c).reduce((m,h)=>m+Object.values(h).reduce((a,s)=>a+Object.keys(s).length,0),0),0));
