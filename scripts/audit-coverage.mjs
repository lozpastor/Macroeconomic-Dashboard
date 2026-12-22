import {readFile,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url), read=async n=>JSON.parse(await readFile(new URL("apps/web/public/data/"+n,root),"utf8"));
const [data,old,snap,trade,us,weo]=await Promise.all(["gdp-dataset.json","observed-gaps.json","official-backfill.json","trade-history.json","us-official.json","weo-observed.json"].map(read));
const countries=data.countries,byIso=new Map(countries.map(c=>[c.iso3,c]));
const priority=s=>s.startsWith("EU-")?5:s==="OECD-2018"?4:s==="IMF-GDD"?3:["WB-QPSD","BIS"].includes(s)?2:1;
for(const c of countries){
 c.official??={};c.official.wbCentralDebt=c.series.publicDebt?.A??{};c.official.wbCashBalance=c.series.deficit?.A??{};
 c.series.publicDebt={A:{},Q:{}};c.series.deficit={A:{}};
 for(const [metric,h] of Object.entries(old.observations?.[c.iso3]??{})){const s=((c.series[metric]??={}).M??={});for(const [p,o] of Object.entries(h))if(!Number.isFinite(s[p])&&Number.isFinite(o.value))s[p]=o.value;}
}
for(const snapshot of [snap,us,weo])for(const [key,map] of Object.entries(snapshot.series)){
 const [raw,f]=key.split(":");const m=raw==="euroUnemployment"?"unemployment":raw;
 for(const [iso,sources] of Object.entries(map)){
  const c=byIso.get(iso);if(!c)continue;
  const h=["euroHicp","gemUnemployment"].includes(m)?(c.official[m]??={}):((c.series[m]??={})[f]??={});
  for(const [src,values] of Object.entries(sources).sort(([a],[b])=>priority(b)-priority(a)))for(const [p,v] of Object.entries(values))if(snapshot.sources[src]&&Number.isFinite(v)&&!Number.isFinite(h[p]))h[p]=v;
 }
}
for(const c of countries){
 const h=((c.series.unemployment??={}).M??={});
 for(const [p,v] of Object.entries(c.official?.euroUnemployment??{}))if(Number.isFinite(v)&&!Number.isFinite(h[p]))h[p]=v;
 for(const [p,r] of Object.entries(trade.totals?.[c.iso3]??{}))if(!c.tradeAnnual?.[p]){
  (c.tradeAnnual??={})[p]=r;((c.series.tradeBalance??={}).A??={})[p]=r.balShare;
 }
}
const de=byIso.get("DEU")?.series.bondYield?.M??{};
for(const c of countries)for(const [p,v] of Object.entries(c.series.bondYield?.M??{}))if(Number.isFinite(v)&&Number.isFinite(de[p]))for(const m of ["riskPremium","countryRisk"]){const h=((c.series[m]??={}).M??={});if(!Number.isFinite(h[p]))h[p]=v-de[p];}
function goods(c,year){
 const x=trade.records[c.iso3]?.[year],l=c.trade?.year===Number(year)?c.trade:null;
 if(x?.source==="UN Comtrade")return x;
 if(l&&Object.keys(l.exports?.categories??{}).length&&Object.keys(l.imports?.categories??{}).length)return l;
 return x??l;
}
const metrics=[
 ["PIB real","gdp","A"],["PIB real","gdp","Q"],["PIB per cápita","gdpPerCapita","A"],["Producción industrial","industrial","M"],["Ventas minoristas","retail","M"],["IPC nacional","cpi","M"],["IPC nacional · media anual","cpi","A"],["IPC subyacente","cpiCore","M"],["Desempleo armonizado OCDE / Eurostat","unemployment","M"],["Confianza consumidor","cci","M"],["Rendimiento bono 10 años","bondYield","M"],["Prima vs Alemania","riskPremium","M"],["Riesgo país","countryRisk","M"],["Deuda gobierno general","publicDebt","A"],["Deuda gobierno general","publicDebt","Q"],["Saldo gobierno general","deficit","A"]
].map(([label,key,f,official])=>({label,key,f,read:c=>official?c.official?.[key]??{}:c.series?.[key]?.[f]??{}}));
const years=Array.from({length:Number(new Date().getUTCFullYear())-2005},(_,i)=>String(2005+i));
for(const [key,label] of [["exports","Exportaciones bienes y servicios"],["imports","Importaciones bienes y servicios"],["expShare","Exportaciones % PIB"],["impShare","Importaciones % PIB"],["balShare","Saldo comercial % PIB"],["balanceValue","Saldo comercial valor"]])metrics.push({key,label,f:"A",read:c=>Object.fromEntries(Object.entries(c.tradeAnnual??{}).map(([p,r])=>[p,key==="balanceValue"?r.exports-r.imports:r[key]]))});
for(const flow of ["exports","imports"]){
 metrics.push({key:"goods-"+flow,label:"Bienes por productos · "+flow,f:"A",read:c=>Object.fromEntries(years.flatMap(p=>{const r=goods(c,p)?.[flow];return r&&Object.keys(r.categories??{}).length?[[p,r.total]]:[]}))});
 for(const cat of data.global.tradeCategories)metrics.push({key:cat.key+"-"+flow,label:cat.label+" · "+flow,f:"A",read:c=>Object.fromEntries(years.flatMap(p=>{const v=goods(c,p)?.[flow]?.categories?.[cat.key];return Number.isFinite(v)?[[p,v]]:[]}))});
}
function expected(f,end){if(!end)return [];if(f==="A")return years.filter(y=>y<=end);const count=f==="M"?12:4;let out=[];for(let y=2005;y<=Number(end.slice(0,4));y++)for(let i=1;i<=count;i++){const p=f==="M"?y+"-"+String(i).padStart(2,"0"):y+"-Q"+i;if(p<=end)out.push(p);}return out;}
function compress(missing,calendar){let result=[],start=null,last=null;const set=new Set(missing);for(const p of calendar){if(set.has(p)){start??=p;last=p;}else if(start){result.push(start===last?start:start+".."+last);start=last=null;}}if(start)result.push(start===last?start:start+".."+last);return result.join(";");}
const lines=[["ISO3","Pais","Metrica","Frecuencia","Primer dato","Ultimo dato","Observaciones","Periodos esperados","Huecos","Periodos sin dato","Estado"]];
let summary=[];
for(const m of metrics){
 const histories=countries.map(c=>{const h=m.read(c);return Object.keys(h).filter(p=>Number.isFinite(h[p])).sort();});
 const latest=histories.flat().sort().at(-1),calendar=expected(m.f,latest);
 let covered=0,complete=0,observations=0,missing=0;
 countries.forEach((c,i)=>{const h=histories[i],set=new Set(h),g=calendar.filter(p=>!set.has(p));if(h.length)covered++;if(!g.length&&h.length)complete++;observations+=h.length;missing+=g.length;lines.push([c.iso3,c.name,m.label,m.f,h[0]??"",h.at(-1)??"",h.length,calendar.length,g.length,compress(g,calendar),!h.length?"Sin datos en las fuentes integradas":g.length?"Parcial":"Completo"]);});
 summary.push({key:m.key,label:m.label,f:m.f,latest,covered,complete,observations,missing});
}
// Daily metrics: report available dates, not calendar days (weekends/market holidays are not missing).
const daily=data.global.fx??{};
let fxCount=0;for(const c of countries){const h=daily[c.currency]??{},p=Object.keys(h).filter(k=>Number.isFinite(h[k])).sort();if(p.length)fxCount++;lines.push([c.iso3,c.name,"Tipo de cambio diario (divisa)","D",p[0]??"",p.at(-1)??"",p.length,"","","",p.length?"Cobertura calendario de cotización":"Sin divisa en fuente"]);} 
const q=v=>'"'+String(v??"").replaceAll('"','""')+'"';
await writeFile(new URL("docs/data-coverage.csv",root),lines.map(r=>r.map(q).join(",")).join("\n")+"\n");
const main=summary.filter(m=>!m.key.endsWith("-exports")&&!m.key.endsWith("-imports")||m.key.startsWith("goods-"));
const all=summary.filter(m=>m.key.endsWith("-exports")||m.key.endsWith("-imports")).filter(m=>!m.key.startsWith("goods-"));
const table=arr=>["| Indicador | Frec. | Último periodo | Países con datos | Sin datos | Completos | Huecos |","|---|---|---|---:|---:|---:|---:|",...arr.map(m=>`| ${m.label} | ${m.f} | ${m.latest??"—"} | ${m.covered} | ${countries.length-m.covered} | ${m.complete} | ${m.missing} |`)].join("\n");
let globalRows=[];for(const [label,h] of [["Fed",data.global.fedRate?.M],["BCE",data.global.ecbRate?.M],["Brent",data.global.bpiOil?.brent?.D],["WTI",data.global.bpiOil?.wti?.D],["US10Y",data.global.us10y?.D],...Object.entries(data.global.indices??{}).map(([k,v])=>[k,v.D])]){const p=Object.keys(h??{}).sort();globalRows.push(`| ${label} | ${p[0]??"—"} | ${p.at(-1)??"—"} | ${p.length} |`);}
await writeFile(new URL("docs/DATA_COVERAGE.md",root),`# Auditoría de cobertura oficial\n\nActualización: ${snap.updatedAt}. Universo: ${countries.length} países y territorios. Horizonte: 2005 hasta el último período observado por indicador. No se cuentan previsiones WEO como observaciones; los tipos diarios no se evalúan contra días festivos o fines de semana. Un hueco significa ausencia en las fuentes integradas, no prueba de que ningún instituto nacional lo publique. [CSV por país, indicador y periodos faltantes](data-coverage.csv).\n\n## Indicadores\n\n${table(main)}\n\n## Comercio de bienes por categorías\n\n${table(all)}\n\n## Mercados y series globales\n\nTipo de cambio diario: ${fxCount}/${countries.length} países disponen de una divisa cubierta; no se exige una cotización por día natural. Índices bursátiles: universo limitado a los índices configurados, no un índice por país.\n\n| Serie | Inicio | Fin | Observaciones |\n|---|---|---|---:|\n${globalRows.join("\n")}\n\n## Límites restantes\n\n- WDI deuda del gobierno central y saldo de caja no se mezclan ni se muestran como duplicados. La deuda del gobierno general usa Eurostat, FMI GDD y QPSD. El saldo observado usa Eurostat, BEA de EE. UU. y el archivo WEO filtrado por LATEST_ACTUAL_ANNUAL_DATA. El archivo WEO completa también huecos de deuda, PIB e IPC anual promedio; se excluyen años después del límite de cada serie y ejercicios fiscales no calendario.\n- El desempleo armonizado usa OCDE y Eurostat (15–74); GEM nacional no se mezcla. IPC nacional y subyacente se conservan; IPCA no se mezcla con IPC nacional.\n- Comext: 27 Estados UE; sumas de capítulos HS2 publicados, EUR convertidos mediante cambio medio anual BCE. EE. UU.: UN Comtrade 2005–2025 (12 categorías de productos, ambos flujos) y BEA bienes y servicios para huecos WDI. Eurostat cuentas nacionales completa bienes y servicios de países europeos, EUR a USD con cambio medio anual BCE. UN Comtrade: recuperación gradual para los otros países, una consulta por país/año; los límites de la API y periodos no publicados impiden completar todo de una vez.\n- EE. UU.: el BLS no recopiló IPC en octubre de 2025, por lo que tampoco puede calcular la variación interanual de octubre de 2026; [aviso oficial](https://www.bls.gov/cpi/notices/2026/12m-changes-202610.htm). Se conservan esos huecos reales.\n- Producción industrial, comercio minorista y PIB trimestral GEM calculan variación interanual desde series oficiales; los ajustes pueden variar por fuente.\n- Cobertura diaria de divisas, índices, futuros de crudo y bonos de referencia depende de los proveedores y del universo configurado; no se imputan días inexistentes.\n`);
console.log(table(main));
