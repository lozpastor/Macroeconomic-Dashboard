import {METRICS,emptyPlan,validatePlan,type Context,type Plan,type Lang,type Source} from "./assistant-contract";
import type {Dataset} from "./dataset";
import {resolveCountryContext,executePlan,type AnalysisResult} from "./assistant-engine";
import {tradeRecordAt,tradeRecordYears,goodsTradeSource} from "./official-backfill";
import {countryDisplayName} from "./comparison";
import {createT} from "./i18n";
export type GoodsFlow="exports"|"imports";
export type TradeCategoryRecord={country:string;year:string;flow:GoodsFlow;values:Record<string,number>;sum:number;source:Source};
export type TradeBreakdownResult={plan:Plan;countries:{iso3:string;iso2:string;name:string}[];flows:GoodsFlow[];categories:string[];records:TradeCategoryRecord[];years:string[];commonYears:string[];defaultYear:string;initialCategory:string;initialFlow?:GoodsFlow;initialUnit?:"value"|"share"};
const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const flowWords=(s:string):GoodsFlow[]=>[
 ...(/exporta(?:n)?(?:cion(?:es)?|r|n)?\b|\bexports?\b|出口/.test(s)?["exports" as const]:[]),
 ...(/importa(?:n)?(?:cion(?:es)?|r|n)?\b|\bimports?\b|进口/.test(s)?["imports" as const]:[])
];
export function flowsForPlan(plan:Plan|undefined):GoodsFlow[]{
 if(!plan)return [];
 if(plan.metric==="exports"||plan.metric==="expShare"||plan.metric.endsWith("_exports"))return ["exports"];
 if(plan.metric==="imports"||plan.metric==="impShare"||plan.metric.endsWith("_imports"))return ["imports"];
 return ["tradeBoth","tradeBalance","balanceValue"].includes(plan.metric)?["exports","imports"]:[];
}
const categoryRules:Record<string,RegExp>={
 machinery:/maquinaria|electronica|electronic|machinery|ordenadores|computadoras|semiconductor|机械|电子/,
 fuels:/combustibles?|energia|petroleo|gas natural|fuels?|energy|oil|燃料|能源/,
 food:/alimentos?|bebidas?|agricol|food|beverages|食品/,
 minerals:/minerales?|metales?(?! preciosos)|minerals?|metals?(?! precious)|矿产/,
 chemicals:/quimic|farmac|chemical|pharma|化工/,
 plastics:/plastic|caucho|rubber|塑料/,
 transport:/transporte|coches?|automovil|vehicul|transport|vehicles?|汽车|运输/,
 textiles:/textil|calzado|textile|footwear|纺织/,
 wood:/madera|papel|wood|paper|木材/,
 preciousMetals:/metales preciosos|joyeria|precious metals|jewelry|贵金属/,
 instruments:/instrumentos?|optica|optical|instruments?|仪器/,
 other:/\botros productos\b|other goods|其他商品/
};
export function tradeCategoryMention(question:string){const s=normalize(question);return Object.keys(categoryRules).find(k=>categoryRules[k].test(s))??"";}
export type TradeIntent={kind:"none"}|{kind:"country"}|{kind:"unsupportedPeriod"}|{kind:"plan";plan:Plan;category:string};
/** Explicit composition or two-flow requests require a different operation, not a recycled total. */
export function tradeIntent(question:string,context:Context,data:Dataset):TradeIntent{
 const s=normalize(question),named=flowWords(s),previous=flowsForPlan(context.lastPlan);
 const current=flowsForPlan(emptyPlan({metric:context.metric}));
 const category=tradeCategoryMention(s);
 const reuseBreakdown=context.lastPlan?.operation==="tradeBreakdown"&&(/(?:^|\b)(?:y en|what about|en 20|anade|agrega|quita|remove|add|incluye)\b|年呢/.test(s)||named.length>0&&/solo|only/.test(s));
 const breakdown=reuseBreakdown||/desglos|categorias?|por productos?|composicion|se componen|por tipo de|por sector|que productos|que exporta|que importa|breakdown|composition|by product|by categor|product mix|分类|构成|哪些商品/.test(s);
 // Specific product histories are compositions too, but do not confuse unrelated sector questions.
 const tradeContext=named.length>0||previous.length>0&&(!/\b(?:pib|desempleo|inflacion|ipc|deuda|gdp|unemployment|inflation|debt)\b/.test(s))||current.length>0&&breakdown;
 const categoryFollowup=!!category&&(named.length>0||context.lastPlan?.operation==="tradeBreakdown"&&/histor|evolu|muestr|desde|hasta|graf|trend|show|history|变化|图/.test(s));
 const both=named.length===2&&/evolu|histor|compar|muestr|datos?|valores?|graf|actual|desde|hasta|en 20\d\d|show|compar|history|trend|chart|数据|变化/.test(s);
 if(!tradeContext||!breakdown&&!categoryFollowup&&!both)return {kind:"none"};
 const selection=resolveCountryContext(question,context,data);
 if(!selection.countries?.length||selection.tooMany)return {kind:"country"};
 if(/\b(?:mensual|trimestral|monthly|quarterly|mes a mes)\b|月度|季度/.test(s))return {kind:"unsupportedPeriod"};
 const flows=named.length?named:previous.length?previous:current.length?current:["exports","imports"];
 const dates=[...s.matchAll(/\b(20\d\d)\b/g)].map(m=>m[1]);
 const historyRequest=/histor|evolu|history|trend|历史|变化/.test(s);
 const inherit=context.lastPlan&&previous.length>0&&selection.followup&&!(historyRequest&&context.lastPlan.from&&context.lastPlan.from===context.lastPlan.to);
 const from=dates[0]??(inherit?context.lastPlan?.from.slice(0,4):"")??"";
 const to=dates[1]??(dates.length===1?/desde|a partir|since|from|以来/.test(s)?"":dates[0]:inherit?context.lastPlan?.to.slice(0,4):"")??"";
 const operation=breakdown||categoryFollowup?"tradeBreakdown":"tradeFlows";
 const metric=flows.length===2?"tradeBoth":flows[0];
 const plan=validatePlan(emptyPlan({operation,metric,frequency:"A",countries:selection.countries,from,to,chart:operation==="tradeBreakdown"?"bar":"line"}));
 return plan?{kind:"plan",plan,category}:{kind:"none"};
}
export function buildTradeBreakdown(data:Dataset,raw:Plan,lang:Lang,initialCategory=""):TradeBreakdownResult{
 const plan=validatePlan(raw);
 if(!plan||plan.operation!=="tradeBreakdown")throw Error("Invalid trade breakdown");
 const flows=flowsForPlan(plan),categories=data.global.tradeCategories.map(c=>c.key);
 const countries=plan.countries.flatMap(iso3=>{const c=data.countries.find(x=>x.iso3===iso3);return c?[{iso3,iso2:c.iso2,name:countryDisplayName(c,lang)}]:[{iso3,iso2:"",name:iso3}];});
 const records:TradeCategoryRecord[]=[];
 for(const country of countries){
  const c=data.countries.find(x=>x.iso3===country.iso3);if(!c)continue;
  for(const year of tradeRecordYears(c)){
   if(plan.from&&year<plan.from.slice(0,4)||plan.to&&year>plan.to.slice(0,4))continue;
   const record=tradeRecordAt(c,year);if(!record)continue;
   for(const flow of flows){
    const raw=record[flow]?.categories??{};
    const values=Object.fromEntries(categories.flatMap(k=>typeof raw[k]==="number"&&Number.isFinite(raw[k])&&raw[k]>=0?[[k,raw[k]]]:[]));
    if(!Object.keys(values).length)continue;
    records.push({country:c.iso3,year,flow,values,sum:Object.values(values).reduce((a,b)=>a+b,0),source:goodsTradeSource(c,year)});
   }
  }
 }
 const years=[...new Set(records.map(r=>r.year))].sort().reverse();
 const commonYears=years.filter(y=>countries.every(c=>flows.every(f=>records.some(r=>r.country===c.iso3&&r.flow===f&&r.year===y))));
 return {plan,countries,flows,categories,records,years,commonYears,defaultYear:commonYears[0]??years[0]??"",initialCategory:categories.includes(initialCategory)?initialCategory:plan.metric.includes("_")?plan.metric.split("_")[0]:""};
}
export function tradeRecord(result:TradeBreakdownResult,country:string,year:string,flow:GoodsFlow){return result.records.find(r=>r.country===country&&r.year===year&&r.flow===flow);}
export function categoryShare(record:TradeCategoryRecord|undefined,key:string):number|null{
 if(!record||!Object.hasOwn(record.values,key)||record.sum<=0)return null;
 return record.values[key]/record.sum*100;
}
export function tradeHistory(result:TradeBreakdownResult,country:string,flow:GoodsFlow,category:string,unit:"value"|"share"="value"){
 return Object.fromEntries(result.records.filter(r=>r.country===country&&r.flow===flow&&Object.hasOwn(r.values,category)).flatMap(r=>{
  const v=unit==="value"?r.values[category]:categoryShare(r,category);return v===null?[]:[[r.year,v]];
 }));
}
export function tradeBreakdownCsv(result:TradeBreakdownResult){
 const quote=(s:string)=>'"'+s.replaceAll('"','""')+'"';
 return ["country,year,flow,category,value_usd,share_of_published_categories_pct,source,url",...result.records.flatMap(r=>result.categories.filter(k=>Object.hasOwn(r.values,k)).map(k=>[r.country,r.year,r.flow,k,String(r.values[k]),String(categoryShare(r,k)??""),r.source.name,r.source.url].map(quote).join(",")))].join("\n")+"\n";
}
export function executeTradeFlows(data:Dataset,plan:Plan,lang:Lang):AnalysisResult[]{
 if(plan.operation!=="tradeFlows"||!validatePlan(plan))throw Error("Invalid trade flows");
 return (["exports","imports"] as const).map(metric=>executePlan(data,{...plan,metric,operation:"series"},lang));
}
export function tradeTopCategories(result:TradeBreakdownResult,year:string,lang:Lang){
 const tr=createT(lang),fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
 return result.countries.flatMap(c=>result.flows.flatMap(flow=>{
  const r=tradeRecord(result,c.iso3,year,flow);if(!r||!r.sum)return [];
  const top=Object.entries(r.values).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const title=lang==="es"?(flow==="exports"?"Exportaciones":"Importaciones"):lang==="en"?(flow==="exports"?"Exports":"Imports"):(flow==="exports"?"出口":"进口");
  return [{id:c.iso3+"_"+flow,text:c.name+" · "+title+": "+top.map(([k])=>tr.tradeCat(k)+" ("+fmt.format(categoryShare(r,k)! )+"%)").join("; ")}];
 }));
}
