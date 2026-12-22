// Complement existing national CPI series with compatible official observations.
// Keep a small, independently refreshed snapshot, so a failed provider cannot
// delete existing data or interrupt the main ETL.
import { readFile, writeFile } from "node:fs/promises";
const output=new URL("../apps/web/public/data/observed-gaps.json",import.meta.url);
const base=new URL("../apps/web/public/data/gdp-dataset.json",import.meta.url);
const dataset=JSON.parse(await readFile(base,"utf8"));
let snapshot={updatedAt:"",observations:{}};
try{snapshot=JSON.parse(await readFile(output,"utf8"));}catch{}
const countries=new Map(dataset.countries.map(c=>[c.iso3,c]));
const byIso2=new Map(dataset.countries.map(c=>[c.iso2,c.iso3]));
const current=new Date().toISOString().slice(0,7);
const sourceDefs={
 "OECD 2018":{name:"OECD · COICOP 2018",url:"https://data-explorer.oecd.org/vis?df%5Bag%5D=OECD.SDD.TPS&df%5Bid%5D=DSD_PRICES_COICOP2018%40DF_PRICES_C2018_ALL"},
 "BIS":{name:"BIS · National CPI",url:"https://data.bis.org/topics/CPI"},
 "INE":{name:"INE · IPC nacional",url:"https://www.ine.es/jaxiT3/Tabla.htm?t=76125"}
};
function add(iso3,metric,period,value,source){
 if(!countries.has(iso3)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||period>current||!Number.isFinite(value))return;
 const rec=(snapshot.observations[iso3]??={});
 const history=(rec[metric]??={});
 // OECD is preferred over BIS. Keep previous valid data if a provider fails.
 const priority={"INE":3,"OECD 2018":2,"BIS":1};
 if((priority[history[period]?.source]??0)>priority[source])return;
 history[period]={value:Math.round(value*100)/100,source};
}
async function request(url,headers={}){
 const response=await fetch(url,{headers,signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error(`HTTP ${response.status} ${url}`);
 return response;
}
async function oecd(metric,code){
 const url=`https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL,1.0/.M.N.CPI.PA.${code}.N.GY?startPeriod=2025-01&dimensionAtObservation=AllDimensions`;
 const d=(await (await request(url,{"Accept":"application/vnd.sdmx.data+json; charset=utf-8"})).json()).data;
 const dims=d.structures[0].dimensions.observation;
 const lookup=Object.fromEntries(dims.map((dim,i)=>[dim.id,i]));
 const obs=d.dataSets[0].observations;
 if(!Object.keys(obs).length)throw Error("Empty OECD dataset");
 let n=0;
 for(const [key,row] of Object.entries(obs)){
  const indexes=key.split(":").map(Number);
  const get=id=>dims[lookup[id]]?.values[indexes[lookup[id]]]?.id;
  if(get("FREQ")!=="M"||get("METHODOLOGY")!=="N"||get("MEASURE")!=="CPI"||get("UNIT_MEASURE")!=="PA"||get("EXPENDITURE")!==code||get("ADJUSTMENT")!=="N"||get("TRANSFORMATION")!=="GY")continue;
  const iso3=get("REF_AREA"),period=get("TIME_PERIOD");
  if(Number.isFinite(row[0])&&countries.has(iso3)){add(iso3,metric,period,row[0],"OECD 2018");n++}
 }
 console.log(metric,n,"official OECD observations");
}
async function ine(){
 const url="https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/IPC290750?nult=24";
 const series=await (await request(url)).json();
 if(series.COD!=="IPC290750"||!Array.isArray(series.Data)||!series.Nombre.includes("Variación anual"))throw Error("Unexpected INE national CPI series");
 for(const row of series.Data)if(!row.Secreto&&Number.isFinite(row.Valor)&&row.FK_Periodo>=1&&row.FK_Periodo<=12){
  add("ESP","cpi",String(row.Anyo)+"-"+String(row.FK_Periodo).padStart(2,"0"),row.Valor,"INE");
 }
 console.log("INE national CPI",series.Data.length,"observations");
}
async function bis(){
 // BIS national CPI (not HICP), monthly year-on-year % change, based on national statistics.
 // Request small groups rather than the huge all-country download.
 const groups=["AR+BR+CN+HK+IN+ID+MY","PH+SG+TH+RU+AE+SA","CL+CO+PE+ZA+RS+TR+KR+IL"];
 let n=0;
 for(const group of groups){
  try{
   const url=`https://stats.bis.org/api/v1/data/BIS,WS_LONG_CPI,1.0/M.${group}.771?startPeriod=2025-01&format=csv`;
   const csv=await (await request(url,{"Accept":"application/vnd.sdmx.data+csv;version=1.0.0"})).text();
   const lines=csv.trim().split(/\r?\n/), header=lines.shift()?.split(",")??[];
   const ix=key=>header.indexOf(key);
   if(["REF_AREA","TIME_PERIOD","OBS_VALUE","FREQ","UNIT_MEASURE"].some(k=>ix(k)<0))throw Error("Unexpected BIS schema");
   for(const line of lines){
    const row=line.split(",");
    if(row[ix("FREQ")]!=="M"||row[ix("UNIT_MEASURE")]!=="771"||!row[ix("OBS_VALUE")]?.trim())continue;
    const iso3=byIso2.get(row[ix("REF_AREA")]),value=Number(row[ix("OBS_VALUE")]);
    if(iso3&&Number.isFinite(value)){add(iso3,"cpi",row[ix("TIME_PERIOD")],value,"BIS");n++}
   }
  }catch(e){console.warn("BIS group",group,e.message)}
 }
 console.log("BIS",n,"official national CPI observations");
}
const results=await Promise.allSettled([oecd("cpi","_T"),oecd("cpiCore","_TXCP01_NRG"),ine(),bis()]);
results.forEach((item,i)=>{if(item.status==="rejected")console.warn("Gapfill source",i,item.reason.message)});
if(!Object.keys(snapshot.observations).length)throw Error("No official CPI observations available");
snapshot.sources=sourceDefs;
snapshot.updatedAt=new Date().toISOString().slice(0,10);
await writeFile(output,JSON.stringify(snapshot)+"\n");
