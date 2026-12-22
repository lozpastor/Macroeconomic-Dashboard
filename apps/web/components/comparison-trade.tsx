"use client";
import { useState } from "react";
import type { EChartsOption } from "echarts";
import { type CountryRow, type GlobalIndicators, usdToBaseFactor } from "@/lib/dataset";
import { formatMoney } from "@/lib/analytics";
import { createT, type Lang } from "@/lib/i18n";
import { countryDisplayName, comparisonMagnitudeColor } from "@/lib/comparison";
import { tradeCategoryAt, tradeCategoryYears, type ComparisonTradeFlow } from "@/lib/comparison-trade";
import { Chart } from "./chart";
import { goodsTradeSource } from "@/lib/official-backfill";
import { Flag } from "./flag";
import { SourceInfo } from "./source-info";
import { countryColors } from "@/lib/comparison";

const words={
 es:{title:"Desglose comercial por productos",flow:"Flujo",year:"Año publicado",category:"Categoría",all:"Todas las categorías",missing:"Sin datos",empty:"No hay datos publicados para esta selección.",note:"UN Comtrade y Eurostat Comext: bienes, suma de capítulos publicados (puede excluir capítulos confidenciales). Comext convertido a USD con el cambio medio anual BCE; sin extrapolación.",source:"Fuente"},
 en:{title:"Trade breakdown by product",flow:"Flow",year:"Published year",category:"Category",all:"All categories",missing:"No data",empty:"No published data for this selection.",note:"UN Comtrade and Eurostat Comext: goods, sum of published chapters (confidential chapters may be excluded). Comext converted to USD using ECB annual average; no extrapolation.",source:"Source"},
 zh:{title:"按商品分类的贸易",flow:"流向",year:"发布年份",category:"类别",all:"全部类别",missing:"无数据",empty:"该选择暂无发布数据。",note:"UN Comtrade 和 Eurostat Comext：仅商品，公布章节合计；ECB 年均汇率折算，缺失数据不外推。",source:"来源"}
};
export function ComparisonTrade({countries,global,lang,baseCurrency,initialFlow,initialCategory}:{countries:CountryRow[];global:GlobalIndicators;lang:Lang;baseCurrency:string;initialFlow:ComparisonTradeFlow;initialCategory?:string}){
 const t=words[lang],tr=createT(lang);
 const [flow,setFlow]=useState<ComparisonTradeFlow>(initialFlow),[category,setCategory]=useState(initialCategory??""),[selectedYear,setYear]=useState("");
 const years=tradeCategoryYears(countries),year=years.includes(selectedYear)?selectedYear:years[0]??"";
 const factor=usdToBaseFactor(global,baseCurrency),currency=factor==null?"USD":baseCurrency;
 const fmt=(n:number)=>formatMoney(n*(factor??1),currency);
 const keys=global.tradeCategories.map(c=>c.key);
 const value=(c:CountryRow,k:string)=>tradeCategoryAt(c,year,k,flow);
 const ordered=keys.filter(k=>countries.some(c=>value(c,k)!=null)).sort((a,b)=>countries.reduce((s,c)=>s+Math.abs(value(c,b)??0)-Math.abs(value(c,a)??0),0));
 const selectedCategory=keys.includes(category)?category:"";
 const hasValues=selectedCategory?countries.some(c=>value(c,selectedCategory)!=null):ordered.length>0;
 const name=(c:CountryRow)=>countryDisplayName(c,lang);
 const option:EChartsOption={
  animation:false, grid:{left:8,right:18,top:15,bottom:22,containLabel:true},
  xAxis:{type:"value",axisLabel:{formatter:(v:number)=>fmt(v),hideOverlap:true},splitLine:{lineStyle:{color:"#e7e5e4",type:"dashed"}}},
  yAxis:{type:"category",inverse:true,data:selectedCategory?countries.map(name):ordered.map(tr.tradeCat),axisLabel:{width:135,overflow:"truncate",fontSize:11},axisLine:{lineStyle:{color:"#d6d3d1"}}},
  tooltip:{trigger:"axis",axisPointer:{type:"shadow"},confine:true,renderMode:"richText",valueFormatter:v=>v==null||v==="-"?t.missing:fmt(Number(v))},
  series:selectedCategory?[{
    type:"bar",name:tr.tradeCat(selectedCategory),barMaxWidth:24,data:countries.map(c=>{const v=value(c,selectedCategory);return v==null?null:{value:v,itemStyle:{color:comparisonMagnitudeColor(countries.map(country=>value(country,selectedCategory)),v)}}})
  }]:countries.map((c,i)=>({type:"bar",name:name(c),barMaxWidth:15,data:ordered.map(k=>value(c,k)),itemStyle:{color:countryColors[i]}}))
 };
 const inputClass="mt-1 block w-full rounded-md border border-stone-300 bg-white p-2 text-sm text-stone-800";
 return <section className="mt-6 border-t border-stone-200 pt-5">
  <div className="flex items-center gap-2"><h3 className="font-serif text-xl text-stone-900">{t.title}</h3><SourceInfo name="UN Comtrade" url="https://comtradeplus.un.org" label={t.source}/><SourceInfo name="Eurostat Comext" url="https://ec.europa.eu/eurostat/databrowser/view/ds-045409/default/table" label={t.source}/></div>
  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
   <label className="text-xs text-stone-500">{t.flow}<select className={inputClass} value={flow} onChange={e=>setFlow(e.target.value as ComparisonTradeFlow)}><option value="exports">{tr.t("exports")}</option><option value="imports">{tr.t("imports")}</option><option value="balance">{tr.t("balanceExpImp")}</option></select></label>
   <label className="text-xs text-stone-500">{t.year}<select className={inputClass} disabled={!years.length} value={year} onChange={e=>setYear(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
   <label className="col-span-2 text-xs text-stone-500 sm:col-span-1">{t.category}<select className={inputClass} value={selectedCategory} onChange={e=>setCategory(e.target.value)}><option value="">{t.all}</option>{keys.map(k=><option key={k} value={k}>{tr.tradeCat(k)}</option>)}</select></label>
  </div>
  <div className="mt-4 flex flex-wrap gap-3">{countries.map((c,i)=><div key={c.iso3} className="flex items-center gap-1.5 text-xs text-stone-600">{!selectedCategory&&<span className="h-2 w-3 rounded-sm" style={{background:countryColors[i]}}/>}<Flag iso2={c.iso2} className="h-4 w-6 rounded-sm"/>{name(c)}{(selectedCategory?value(c,selectedCategory)!=null:ordered.some(k=>value(c,k)!=null))&&<SourceInfo {...goodsTradeSource(c,year)} label={t.source}/>}  {!(selectedCategory?value(c,selectedCategory)!=null:ordered.some(k=>value(c,k)!=null))&&<span className="text-stone-400">({t.missing})</span>}</div>)}</div>
  {hasValues?<Chart option={option} height={selectedCategory?Math.max(200,countries.length*38+60):Math.max(300,ordered.length*(countries.length*15+16)+50)}/>:<p className="py-12 text-center text-sm text-stone-500">{t.empty}</p>}
  <p className="mt-2 text-xs text-stone-500">{t.note}</p>
 </section>;
}
