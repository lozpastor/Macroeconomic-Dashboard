import type { CountryRow } from "./dataset";
import { tradeRecordAt,tradeRecordYears } from "./official-backfill";
export type ComparisonTradeFlow="exports"|"imports"|"balance";

/** Published annual goods categories only. No temporal allocation or zero-fill. */
export function tradeCategoryAt(country:CountryRow,year:string,key:string,flow:ComparisonTradeFlow):number|null{
 const trade=tradeRecordAt(country,year);
 if(!trade)return null;
 const exp=trade.exports?.categories[key],imp=trade.imports?.categories[key];
 if(flow==="exports")return typeof exp==="number"&&Number.isFinite(exp)?exp:null;
 if(flow==="imports")return typeof imp==="number"&&Number.isFinite(imp)?imp:null;
 return typeof exp==="number"&&typeof imp==="number"&&Number.isFinite(exp)&&Number.isFinite(imp)?exp-imp:null;
}
export function tradeCategoryYears(countries:CountryRow[]){
 return [...new Set(countries.flatMap(tradeRecordYears))].sort().reverse();
}
export function tradeCategorySeries(country:CountryRow,key:string,flow:ComparisonTradeFlow){
 return Object.fromEntries(tradeRecordYears(country).flatMap(year=>{const value=tradeCategoryAt(country,year,key,flow);return value==null?[]:[[year,value]];}));
}
export function isAnnualTradeMetric(key:string){
 return ["exports","imports","expShare","impShare","balShare","balanceValue","wbBalance"].includes(key);
}
export function tradeFlowForMetric(key:string):ComparisonTradeFlow{
 return key==="impShare"||key.endsWith("imports")?"imports":key==="balShare"||key==="balanceValue"||key==="wbBalance"?"balance":"exports";
}
