"use client";
import { useState } from "react";
import type { EChartsOption } from "echarts";
import type { Frequency } from "@/lib/demo-data";
import type { CountryRow, GlobalIndicators } from "@/lib/dataset";
import type { Lang } from "@/lib/i18n";
import { formatPeriod } from "@/lib/analytics";
import { historicalPeriods, countryDisplayName, countryColors } from "@/lib/comparison";
import { observationSource } from "@/lib/gapfill";
import { goodsTradeSource } from "@/lib/official-backfill";
import { Chart } from "./chart";
import { Flag } from "./flag";
import { SourceInfo } from "./source-info";
import { ComparisonTrade } from "./comparison-trade";
import { isAnnualTradeMetric, tradeFlowForMetric } from "@/lib/comparison-trade";

export type ComparisonRow={key:string;label:string;source:string;url:string;freq:Frequency;series:(c:CountryRow)=>Record<string,number>;format:(n:number)=>string};
export type ComparisonGroup={key:string;label:string;rows:ComparisonRow[]};
export { countryColors } from "@/lib/comparison";
export function rowSource(row:ComparisonRow,country:CountryRow,period:string){
 const key=row.key.endsWith(row.freq)?row.key.slice(0,-1):row.key;
 if(row.source.includes("Comtrade"))return goodsTradeSource(country,period);
 return observationSource(country,key,period)??{name:row.source,url:row.url};
}
const words={
 es:{title:"Evolución histórica",metric:"Indicador",from:"Desde",to:"Hasta",all:"Todo el periodo",five:"5 años",ten:"10 años",empty:"No hay observaciones para este intervalo.",missing:"Sin datos",note:"Las líneas conservan los huecos sin datos. Las series del FMI pueden incluir estimaciones y previsiones; los importes convertidos usan el tipo de cambio actual.",source:"Fuente",line:"Líneas",bars:"Barras"},
 en:{title:"Historical evolution",metric:"Indicator",from:"From",to:"To",all:"Full period",five:"5 years",ten:"10 years",empty:"No observations for this range.",missing:"No data",note:"Lines retain missing observations as gaps. IMF series may include estimates and forecasts; converted amounts use the current exchange rate.",source:"Source",line:"Lines",bars:"Bars"},
 zh:{title:"历史趋势",metric:"指标",from:"起始",to:"结束",all:"全部期间",five:"5年",ten:"10年",empty:"该期间没有数据。",missing:"无数据",note:"缺失数据保留为空白。IMF 数据可能包含估计和预测；金额按当前汇率换算。",source:"来源",line:"折线",bars:"柱状"}
};
export function ComparisonHistory({groups,countries,lang,metric,setMetric,global,baseCurrency}:{groups:ComparisonGroup[];countries:CountryRow[];lang:Lang;metric:string;setMetric:(s:string)=>void;global:GlobalIndicators;baseCurrency:string}){
 const t=words[lang], [bounds,setBounds]=useState<{key:string;from:string;to:string}|null>(null);
 const [chartChoice,setChartChoice]=useState<{key:string;type:"line"|"bar"}|null>(null);
 const row=groups.flatMap(g=>g.rows).find(r=>r.key===metric)??groups[0]?.rows[0];
 if(!row)return null;
 const annualTrade=isAnnualTradeMetric(row.key);
 const product=global.tradeCategories.find(c=>row.key===c.key+"exports"||row.key===c.key+"imports");
 const showTrade=annualTrade||!!product;
 const barMode=annualTrade&&(chartChoice?.key===row.key?chartChoice.type==="bar":true);
 const series=countries.map(row.series), dates=historicalPeriods(series,row.freq);
 const years=[...new Set(dates.map(d=>d.slice(0,4)))];
 const first=years[0]??"",last=years.at(-1)??"";
 const current=bounds?.key===row.key?bounds:null;
 const from=current&&years.includes(current.from)?current.from:first, to=current&&years.includes(current.to)?current.to:last;
 const range=dates.filter(d=>d.slice(0,4)>=from&&d.slice(0,4)<=to);
 const setRange=(a:string,b:string)=>setBounds({key:row.key,from:a,to:b});
 const hasValues=series.some(s=>range.some(d=>Number.isFinite(s[d])));
 const preset=(n:number)=>setRange(years.find(y=>Number(y)>=Number(last)-n+1)??first,last);
 const option:EChartsOption={
  animation:false, color:countryColors, grid:{left:12,right:18,bottom:22,top:25,containLabel:true},
  xAxis:{type:"category",data:range,boundaryGap:barMode,axisLabel:{hideOverlap:true,formatter:(p:string)=>formatPeriod(p,row.freq)},axisLine:{lineStyle:{color:"#d6d3d1"}}},
  yAxis:{type:"value",axisLabel:{formatter:(v:number)=>row.format(v)},splitLine:{lineStyle:{color:"#e7e5e4",type:"dashed"}}},
  tooltip:{trigger:"axis",renderMode:"richText",confine:true,formatter:(params:unknown)=>{
    const entries=params as {seriesIndex:number;axisValue:string;value:number|null}[];
    const date=entries[0]?.axisValue;
    if(!date)return "";
    return [formatPeriod(date,row.freq),...countries.map((c,i)=>{
      const v=series[i][date]; return `${countryDisplayName(c,lang)}: ${Number.isFinite(v)?row.format(v)+" · "+rowSource(row,c,date).name:t.missing}`;
    })].join("\n");
  }},
  series:countries.map((c,i)=>{
    const data=range.map(d=>Number.isFinite(series[i][d])?series[i][d]:null);
    const name=countryDisplayName(c,lang),itemStyle={color:countryColors[i]};
    return barMode?{name,type:"bar" as const,barMaxWidth:20,itemStyle,data,emphasis:{focus:"series" as const}}:{name,type:"line" as const,connectNulls:false,showSymbol:true,symbolSize:range.length<=35?6:3,emphasis:{focus:"series" as const},lineStyle:{width:2.5},itemStyle,data};
  })
 };
 return <section id="comparison-history" className="mt-8 scroll-mt-6 rounded-lg border border-stone-200 bg-white p-4 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-serif text-2xl text-stone-900">{t.title}</h2><div className="flex flex-wrap gap-1">{[[t.all,0],[t.five,5],[t.ten,10]].map(([label,n])=><button type="button" key={label} disabled={!dates.length} onClick={()=>n?preset(Number(n)):setRange(first,last)} className="rounded border border-stone-200 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-100 disabled:opacity-40">{label}</button>)}</div></div>
  <div className="mt-4 flex flex-wrap items-end gap-3">
   <label className="min-w-0 flex-1 text-xs text-stone-500">{t.metric}<select value={row.key} onChange={e=>{setMetric(e.target.value);setBounds(null)}} className="mt-1 block w-full rounded-md border border-stone-300 bg-white p-2 text-sm text-stone-800">{groups.filter(g=>g.rows.length).map(g=><optgroup key={g.key} label={g.label}>{g.rows.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}</optgroup>)}</select></label>
   <label className="text-xs text-stone-500">{t.from}<select disabled={!years.length} value={from} onChange={e=>setRange(e.target.value,to)} className="mt-1 block rounded-md border border-stone-300 bg-white p-2 text-sm text-stone-800">{years.filter(y=>y<=to).map(y=><option key={y}>{y}</option>)}</select></label>
   <label className="text-xs text-stone-500">{t.to}<select disabled={!years.length} value={to} onChange={e=>setRange(from,e.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white p-2 text-sm text-stone-800">{years.filter(y=>y>=from).map(y=><option key={y}>{y}</option>)}</select></label>
   {annualTrade&&<div className="flex overflow-hidden rounded-md border border-stone-300 bg-white">{(["bar","line"] as const).map(type=><button type="button" key={type} aria-pressed={barMode===(type==="bar")} onClick={()=>setChartChoice({key:row.key,type})} className={`px-3 py-2 text-sm ${barMode===(type==="bar")?"bg-[#234c3a] text-white":"text-stone-600 hover:bg-stone-100"}`}>{type==="bar"?t.bars:t.line}</button>)}</div>}
   <SourceInfo name={row.source} url={row.url} label={t.source}/>
  </div>
  <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">{countries.map((c,i)=><div key={c.iso3} className="flex items-center gap-2 text-sm text-stone-700"><span className="h-1 w-5 rounded" style={{background:countryColors[i]}}/><Flag iso2={c.iso2} className="h-4 w-6 rounded-sm"/>{countryDisplayName(c,lang)}{!range.some(d=>Number.isFinite(series[i][d]))&&<span className="text-xs text-stone-400">({t.missing})</span>}</div>)}</div>
  {hasValues?<Chart option={option} height={390}/>:<p className="py-16 text-center text-sm text-stone-500">{t.empty}</p>}
  <p className="mt-2 text-xs text-stone-500">{t.note}</p>
  {showTrade&&<ComparisonTrade key={row.key} countries={countries} global={global} lang={lang} baseCurrency={baseCurrency} initialFlow={tradeFlowForMetric(row.key)} initialCategory={product?.key}/>}
 </section>;
}
