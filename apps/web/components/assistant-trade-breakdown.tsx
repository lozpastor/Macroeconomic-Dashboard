"use client";
import {useState} from "react";
import type {EChartsOption} from "echarts";
import {Flag} from "./flag";
import {Chart} from "./chart";
import {SourceInfo} from "./source-info";
import {countryColors} from "@/lib/comparison";
import {createT} from "@/lib/i18n";
import type {Lang} from "@/lib/assistant-contract";
import {categoryShare,tradeRecord,tradeHistory,tradeBreakdownCsv,tradeTopCategories,type TradeBreakdownResult,type GoodsFlow} from "@/lib/assistant-trade";

export function TradeBreakdownAnswer({result:r,lang,onSelection}:{result:TradeBreakdownResult;lang:Lang;onSelection?:(year:string,category:string,flow:GoodsFlow,unit:"value"|"share")=>void}){
 const t=createT(lang),[year,setYear]=useState(r.defaultYear),[flow,setFlow]=useState(r.initialFlow&&r.flows.includes(r.initialFlow)?r.initialFlow:r.flows[0]),[category,setCategory]=useState(r.initialCategory||r.categories[0]),[unit,setUnit]=useState<"value"|"share">(r.initialUnit??"value");
 const L=(es:string,en:string,zh:string)=>({es,en,zh})[lang];
 const flowLabel=(f:string)=>f==="exports"?L("Exportaciones","Exports","出口"):L("Importaciones","Imports","进口");
 const fmt=(n:number|null|undefined,u=unit)=>n==null?"—":new Intl.NumberFormat(lang,{maximumFractionDigits:2,...(u==="value"?{notation:"compact" as const}: {})}).format(n)+(u==="share"?"%":" USD");
 const records=r.countries.map(c=>tradeRecord(r,c.iso3,year,flow));
 const value=(i:number,k:string)=>unit==="share"?categoryShare(records[i],k):records[i]?.values[k]??null;
 const opts="rounded border border-stone-300 bg-white p-1.5 text-xs max-w-full";
 const bar:EChartsOption={animation:false,color:countryColors,legend:{top:0,type:"scroll",textStyle:{fontSize:10}},grid:{left:8,right:10,top:32,bottom:10,containLabel:true},xAxis:{type:"value",axisLabel:{formatter:v=>fmt(Number(v))}},yAxis:{type:"category",inverse:true,data:r.categories.map(t.tradeCat),axisLabel:{width:105,overflow:"truncate",fontSize:10}},tooltip:{trigger:"axis",confine:true,valueFormatter:v=>fmt(v==null?null:Number(v))},series:r.countries.map((c,i)=>({name:c.name,type:"bar",barMaxWidth:16,data:r.categories.map(k=>value(i,k))}))};
 const years=r.years.length?Array.from({length:Number(r.years[0])-Number(r.years.at(-1))+1},(_,i)=>String(Number(r.years.at(-1))+i)):[],histories=r.countries.map(c=>tradeHistory(r,c.iso3,flow,category,unit));
 const history:EChartsOption={animation:false,color:countryColors,legend:{top:0,type:"scroll",textStyle:{fontSize:10}},grid:{left:8,right:10,top:32,bottom:15,containLabel:true},xAxis:{type:"category",data:years},yAxis:{type:"value",axisLabel:{formatter:v=>fmt(Number(v))}},tooltip:{trigger:"axis",confine:true,valueFormatter:v=>fmt(v==null?null:Number(v))},series:r.countries.map((c,i)=>({name:c.name,type:"line",connectNulls:false,showSymbol:years.length<30,data:years.map(y=>histories[i][y]??null)}))};
 const facts=tradeTopCategories(r,year,lang);
 function download(){const url=URL.createObjectURL(new Blob([tradeBreakdownCsv(r)],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="macro-ai-trade-categories.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="space-y-3"><h3 className="text-sm font-semibold text-stone-900">{L("Comercio de bienes por categorías","Goods trade by category","货物贸易分类")}</h3>
 {!r.years.length?<p className="text-xs text-stone-600">{L("No hay datos por categorías para los países y periodo solicitados.","No category data for the requested countries and period.","没有所选国家和时期的分类数据。")}</p>:<>
 <div className="flex flex-wrap gap-2"><select className={opts} aria-label={L("Flujo","Flow","流向")} value={flow} onChange={e=>{const next=e.target.value as GoodsFlow;setFlow(next);onSelection?.(year,category,next,unit);}}>{r.flows.map(f=><option key={f} value={f}>{flowLabel(f)}</option>)}</select><select className={opts} aria-label={L("Año","Year","年份")} value={year} onChange={e=>{setYear(e.target.value);onSelection?.(e.target.value,category,flow,unit);}}>{r.years.map(y=><option key={y} value={y}>{y}{!r.commonYears.includes(y)?" *":""}</option>)}</select><select className={opts} aria-label={L("Unidad","Unit","单位")} value={unit} onChange={e=>{const next=e.target.value as typeof unit;setUnit(next);onSelection?.(year,category,flow,next);}}><option value="value">USD</option><option value="share">%</option></select></div>
 {!r.commonYears.includes(year)&&<p className="text-xs text-amber-700">{L("* Cobertura parcial: no todos los países y flujos tienen datos en este año.","* Partial coverage: not all countries and flows have observations in this year.","* 部分覆盖：并非所有国家和流向均有数据。")}</p>}
 <div className="overflow-auto max-h-80 rounded border border-stone-200"><table className="w-full text-xs"><thead className="sticky top-0 bg-stone-100"><tr><th className="p-2 text-left">{L("Categoría","Category","类别")}</th>{r.countries.map((c,i)=><th key={c.iso3} className="p-2 text-right" style={{color:countryColors[i]}}><Flag iso2={c.iso2} className="inline-block w-4 mr-1"/> {c.name}{records[i]&&<SourceInfo {...records[i]!.source} label={L("Fuente","Source","来源")}/>}</th>)}</tr></thead><tbody>{r.categories.map(k=><tr key={k} className="border-t border-stone-100"><td className="p-2">{t.tradeCat(k)}</td>{records.map((rec,i)=><td key={i} className="p-2 text-right tabular-nums whitespace-nowrap">{fmt(rec?.values[k],"value")}<div className="text-[10px] text-stone-500">{fmt(categoryShare(rec,k),"share")}</div></td>)}</tr>)}</tbody></table></div>
 <Chart option={bar} height={Math.max(300,r.categories.length*(r.countries.length*7+12))}/>
 <h4 className="text-xs font-semibold">{L("Evolución por categoría","History by category","分类历史变化")}</h4><select className={opts} aria-label={L("Categoría histórica","Historical category","历史类别")} value={category} onChange={e=>{setCategory(e.target.value);onSelection?.(year,e.target.value,flow,unit);}}>{r.categories.map(k=><option key={k} value={k}>{t.tradeCat(k)}</option>)}</select><Chart option={history} height={230}/>
 {facts.length>0&&<div className="rounded bg-[#f0f5f1] p-3 text-xs"><h4 className="font-semibold">{L("Principales categorías","Leading categories","主要类别")} · {year}</h4><ul className="list-disc pl-4 mt-2 space-y-1">{facts.map(f=><li key={f.id}>{f.text}</li>)}</ul></div>}
 <button type="button" className={opts} onClick={download}>{L("Descargar CSV","Download CSV","下载CSV")}</button></>}
 <p className="text-[11px] leading-relaxed text-stone-500">{L("Solo bienes (productos): no incluye servicios. El porcentaje se calcula sobre la suma de las categorías publicadas; los datos ausentes no son cero. El total puede diferir de bienes y servicios.","Goods only, not services. Shares are calculated over published category values; missing data are not zeros. Totals may differ from goods and services.","仅货物，不含服务。占比以已公布类别总额计算，缺失不等于零；总额可能与货物及服务不同。")}</p></div>;
}
