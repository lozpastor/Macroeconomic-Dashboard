// BEA and BLS published US observations, via Federal Reserve FRED.
// Keep a persistent snapshot; a failed provider must not delete prior releases.
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
const file=new URL("../apps/web/public/data/us-official.json",import.meta.url);
let snap={updatedAt:"",series:{},sources:{}};
try{snap=JSON.parse(await readFile(file,"utf8"))}catch{}
const cache=process.env.USA_BEA_CACHE;
const today=new Date().toISOString().slice(0,10);
async function fred(id){
 const csv=cache?await readFile(join(cache,id+".csv"),"utf8"):await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id="+id,{signal:AbortSignal.timeout(45000)}).then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.text()});
 const [head,...lines]=csv.trim().split(/\r?\n/);
 if(head!=="observation_date,"+id&&head!=="DATE,"+id)throw Error("Invalid FRED response "+id);
 return Object.fromEntries(lines.map(l=>l.split(",")).filter(([p,v])=>/^\d{4}-\d{2}-01$/.test(p)&&v&&Number.isFinite(Number(v))).map(([p,v])=>[p,Number(v)]));
}
function save(metric,id,name,url,h){
 if(!Object.keys(h).length)throw Error("No observations "+id);
 snap.sources[id]={name,url};
 const sources=((snap.series[metric]??={}).USA??={});
 sources[id]={...sources[id],...h};
}
const tasks=[
 (async()=>{const [balance,gdp]=await Promise.all(["AD01RC1A027NBEA","GDPA"].map(fred));const h={};for(const [p,v] of Object.entries(balance))if(p>="2005-01-01"&&p.slice(0,4)<today.slice(0,4)&&gdp[p]>0)h[p.slice(0,4)]=100*v/gdp[p];save("deficit:A","US-BEA","US BEA · general government net lending/borrowing (% GDP)","https://fred.stlouisfed.org/series/AD01RC1A027NBEA",h)})(),
 (async()=>{const index=await fred("CPILFENS"),h={};for(const [p,v] of Object.entries(index)){const prev=String(Number(p.slice(0,4))-1)+p.slice(4);if(p>="2005-01-01"&&p<=today&&index[prev]>0&&v>0)h[p.slice(0,7)]=100*(v/index[prev]-1);}save("cpiCore:M","US-BLS","US BLS · core CPI, unadjusted, YoY (via FRED)","https://fred.stlouisfed.org/series/CPILFENS",h)})()
];
const results=await Promise.allSettled(tasks);results.forEach(r=>{if(r.status==="rejected")console.warn("US official source",r.reason.message)});
if(Object.keys(snap.series).length){snap.updatedAt=today;await writeFile(file,JSON.stringify(snap)+"\n");}else throw Error("No US official observations");
