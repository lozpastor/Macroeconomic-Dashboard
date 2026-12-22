import type { CountryRow, Dataset, TradeFlow } from "./dataset";
import type { Frequency, MetricKey } from "./demo-data";
export type BackfillSnapshot={updatedAt:string;series:Record<string,Record<string,Record<string,Record<string,number>>>>;sources:Record<string,{name:string;url:string}>};
export type GoodsTradeRecord={year:number;source?:string;exports?:TradeFlow;imports?:TradeFlow};
export type TradeHistorySnapshot={updatedAt:string;records:Record<string,Record<string,GoodsTradeRecord>>;cursor?:number};
const priority=(s:string)=>s.startsWith("EU-")?5:s==="OECD-2018"?4:s==="IMF-GDD"?3:s==="WB-QPSD"||s==="BIS"?2:1;
const officialFields=new Set(["euroUnemployment","euroHicp","gemUnemployment"]);

/** World Bank central-government debt and cash balance are distinct from general
 * government gross debt and ESA B9. Preserve the old data, never splice them. */
export function applyOfficialBackfill(data:Dataset,snapshot?:BackfillSnapshot){
 const countries=new Map(data.countries.map(c=>[c.iso3,c]));
 for(const c of data.countries){
  c.official??={};
  if(c.series.publicDebt?.A)c.official.wbCentralDebt={...c.official.wbCentralDebt,...c.series.publicDebt.A};
  if(c.series.deficit?.A)c.official.wbCashBalance={...c.official.wbCashBalance,...c.series.deficit.A};
  c.series.publicDebt={A:{},Q:{}};
  c.series.deficit={A:{}};
 }
 if(snapshot&&data.sources){
  for(const src of Object.values(snapshot.sources))if(!data.sources.some(s=>s.url===src.url&&s.name===src.name))data.sources.push({...src,detail:"Official observed backfill; source definitions retained."});
 }
 if(snapshot)for(const [key,countryMap] of Object.entries(snapshot.series)){
  const [metric,freq]=key.split(":") as [MetricKey,Frequency];
  if(!data.periods[freq])continue;
  const periods=new Set(data.periods[freq]);
  for(const [iso,sources] of Object.entries(countryMap)){
   const c=countries.get(iso);if(!c)continue;
   const history=officialFields.has(metric)?((c.official??={})[metric]??={}):((c.series[metric]??={})[freq]??={});
   for(const [src,values] of Object.entries(sources).sort(([a],[b])=>priority(b)-priority(a))){
    const source=snapshot.sources[src];if(!source)continue;
    for(const [period,value] of Object.entries(values)){
     if(!Number.isFinite(value)||Number.isFinite(history[period]))continue;
     history[period]=value;periods.add(period);((c.observationSources??={})[metric]??={})[period]=source;
    }
   }
  }
  data.periods[freq]=[...periods].sort();
 }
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
  const found=snapshot.records[c.iso3];if(!found)continue;
  c.tradeHistory={...c.tradeHistory,...found};
 }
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
