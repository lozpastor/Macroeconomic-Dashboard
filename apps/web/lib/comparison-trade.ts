import type { CountryRow } from "./dataset";
export type ComparisonTradeFlow="exports"|"imports"|"balance";

/** Published annual goods categories only. No temporal allocation or zero-fill. */
export function tradeCategoryAt(country:CountryRow,year:string,key:string,flow:ComparisonTradeFlow):number|null{
 const trade=country.trade;
 if(!trade||String(trade.year)!==year)return null;
 const exp=trade.exports.categories[key],imp=trade.imports.categories[key];
 if(flow==="exports")return Number.isFinite(exp)?exp:null;
 if(flow==="imports")return Number.isFinite(imp)?imp:null;
 return Number.isFinite(exp)&&Number.isFinite(imp)?exp-imp:null;
}
export function tradeCategoryYears(countries:CountryRow[]){
 return [...new Set(countries.flatMap(c=>c.trade?[String(c.trade.year)]:[]))].sort().reverse();
}
export function isAnnualTradeMetric(key:string){
 return ["exports","imports","expShare","impShare","balShare","balanceValue","wbBalance"].includes(key);
}
export function tradeFlowForMetric(key:string):ComparisonTradeFlow{
 return key==="impShare"||key.endsWith("imports")?"imports":key==="balShare"||key==="balanceValue"||key==="wbBalance"?"balance":"exports";
}
