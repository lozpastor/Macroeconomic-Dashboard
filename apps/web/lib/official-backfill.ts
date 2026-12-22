import type { CountryRow, Dataset, TradeFlow, TradePeriodRec } from "./dataset";
import type { Frequency, MetricKey } from "./demo-data";
export type BackfillSnapshot={updatedAt:string;series:Record<string,Record<string,Record<string,Record<string,number>>>>;sources:Record<string,{name:string;url:string}>};
export type GoodsTradeRecord={year:number;source?:string;exports?:TradeFlow;imports?:TradeFlow};
export type TradeHistorySnapshot={updatedAt:string;records:Record<string,Record<string,GoodsTradeRecord>>;cursor?:number;totals?:Record<string,Record<string,TradePeriodRec>>};
const priority=(s:string)=>s.startsWith("EU-")?5:s==="OECD-2018"?4:s==="IMF-GDD"?3:s==="WB-QPSD"||s==="BIS"?2:1;
const officialFields=new Set(["euroHicp","gemUnemployment"]);
const euroUnemploymentSource={name:"Eurostat · unemployment (15–74, seasonally adjusted)",url:"https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table"};

/** World Bank central-government debt and cash balance are distinct from general
 * government gross debt and ESA B9. Preserve the old data, never splice them. */
export function applyOfficialBackfill(data:Dataset,baseline?:BackfillSnapshot,...additional:(BackfillSnapshot|undefined)[]){
 const countries=new Map(data.countries.map(c=>[c.iso3,c]));
 for(const c of data.countries){
  c.official??={};
  if(c.series.publicDebt?.A)c.official.wbCentralDebt={...c.official.wbCentralDebt,...c.series.publicDebt.A};
  if(c.series.deficit?.A)c.official.wbCashBalance={...c.official.wbCashBalance,...c.series.deficit.A};
  c.series.publicDebt={A:{},Q:{}};
  c.series.deficit={A:{}};
 }
 for(const snapshot of [baseline,...additional]){
 if(snapshot&&data.sources){
  for(const src of Object.values(snapshot.sources))if(!data.sources.some(s=>s.url===src.url&&s.name===src.name))data.sources.push({...src,detail:"Official observed backfill; source definitions retained."});
 }
 if(snapshot)for(const [key,countryMap] of Object.entries(snapshot.series)){
  const [rawMetric,freq]=key.split(":") as [MetricKey,Frequency];
  const metric=rawMetric==="euroUnemployment"?"unemployment":rawMetric;
  if(!data.periods[freq])continue;
  const periods=new Set(data.periods[freq]);
  for(const [iso,sources] of Object.entries(countryMap)){
   const c=countries.get(iso);if(!c)continue;
   const history=officialFields.has(metric)?((c.official??={})[metric]??={}):((c.series[metric]??={})[freq]??={});
   for(const [src,values] of Object.entries(sources).sort(([a],[b])=>priority(b)-priority(a))){
    const source=rawMetric==="euroUnemployment"&&src.startsWith("EU-")?euroUnemploymentSource:snapshot.sources[src];if(!source)continue;
    for(const [period,value] of Object.entries(values)){
     if(!Number.isFinite(value)||Number.isFinite(history[period]))continue;
     history[period]=value;periods.add(period);((c.observationSources??={})[metric]??={})[period]=source;
    }
   }
  }
  data.periods[freq]=[...periods].sort();
 }
 }
 // The original Eurostat supplement is also usable when the independent snapshot
 // is temporarily unavailable. OECD harmonised observations retain priority.
 for(const c of data.countries){
  const h=((c.series.unemployment??={}).M??={});
  for(const [p,v] of Object.entries(c.official?.euroUnemployment??{})){
   if(!Number.isFinite(v)||Number.isFinite(h[p]))continue;
   h[p]=v;((c.observationSources??={}).unemployment??={})[p]=euroUnemploymentSource;
   if(!data.periods.M.includes(p))data.periods.M.push(p);
  }
 }
 data.periods.M.sort();
 // Bond spreads are computed only where both observations actually exist.
 const de=countries.get("DEU")?.series.bondYield?.M??{};
 for(const c of data.countries)for(const [period,value] of Object.entries(c.series.bondYield?.M??{})){
  if(!Number.isFinite(de[period])||!Number.isFinite(value))continue;
  const v=Math.round((value-de[period])*10000)/10000;
  for(const metric of ["riskPremium","countryRisk"] as const){
   const h=((c.series[metric]??={}).M??={});
   if(!Number.isFinite(h[period])){
    h[period]=v;
    ((c.observationSources??={})[metric]??={})[period]={name:"Differential vs Germany · official bond yields",url:"https://ec.europa.eu/eurostat/databrowser/view/irt_lt_mcby_m/default/table"};
   }
  }
 }
 return data;
}
export function applyTradeHistory(data:Dataset,snapshot:TradeHistorySnapshot){
 for(const c of data.countries){
  const found=snapshot.records[c.iso3];if(found)c.tradeHistory={...c.tradeHistory,...found};
  for(const [year,rec] of Object.entries(snapshot.totals?.[c.iso3]??{})){
   if(c.tradeAnnual?.[year]||!Object.values(rec).every(Number.isFinite))continue;
   (c.tradeAnnual??={})[year]=rec;
   (c.tradeAnnualSources??={})[year]=c.iso3==="USA"?{name:"US BEA · national accounts (via FRED)",url:"https://apps.bea.gov/iTable/?reqid=19&step=2"}:{name:"Eurostat · national accounts (ECB annual FX)",url:"https://ec.europa.eu/eurostat/databrowser/view/nama_10_gdp/default/table"};
   ((c.series.tradeBalance??={}).A??={})[year]=rec.balShare;
  }
 }
 if(data.tradePeriods)data.tradePeriods.A=[...new Set(data.countries.flatMap(c=>[...Object.keys(c.tradeAnnual??{}),...tradeRecordYears(c)]))].sort();
 return data;
}
export function tradeRecordAt(c:CountryRow,year:string):GoodsTradeRecord|undefined{
 const historical=c.tradeHistory?.[year],legacy=c.trade&&String(c.trade.year)===year?c.trade:undefined;
 if(historical?.source==="UN Comtrade")return historical;
 if(legacy&&Object.keys(legacy.exports?.categories??{}).length&&Object.keys(legacy.imports?.categories??{}).length)return {...legacy,source:"UN Comtrade"};
 return historical??(legacy?{...legacy,source:"UN Comtrade"}:undefined);
}
export function tradeRecordYears(c:CountryRow){
 return [...new Set([...Object.keys(c.tradeHistory??{}),...(c.trade?[String(c.trade.year)]:[])])].sort();
}
export function goodsTradeSource(c:CountryRow,year:string){
 return tradeRecordAt(c,year)?.source==="Eurostat Comext"?{name:"Eurostat Comext · HS2 (ECB annual FX)",url:"https://ec.europa.eu/eurostat/databrowser/view/ds-045409/default/table"}:{name:"UN Comtrade · HS2",url:"https://comtradeplus.un.org"};
}
