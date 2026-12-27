"use client";
import {useEffect,useRef,useState} from "react";
import {Bot,ChartNoAxesCombined,ChevronDown,Download,Info,LoaderCircle,Send,Trash2,X} from "lucide-react";
import type {EChartsOption} from "echarts";
import {Chart} from "./chart";
import {TradeBreakdownAnswer} from "./assistant-trade-breakdown";
import {tradeIntent,buildTradeBreakdown,executeTradeFlows,tradeTopCategories,type TradeBreakdownResult} from "@/lib/assistant-trade";
import {suggestedQuestions,isCausalQuestion,causalHypotheses} from "@/lib/assistant-suggestions";
import {SourceInfo} from "./source-info";
import {METRICS,validatePlan,type Context,type ExternalResult,type Lang,type Plan} from "@/lib/assistant-contract";
import {directPlan,explicitDataPlan,recoverDataPlan,executePlan,resultCsv,resolveCountryContext,enforceCountryContext,mentionedMetric,type AnalysisResult} from "@/lib/assistant-engine";
import type {Dataset} from "@/lib/dataset";
import {buildInsights,isInsightRequest,selectInsightFacts,type InsightFact,type InsightReport} from "@/lib/assistant-insights";
import {countryColors,countryDisplayName} from "@/lib/comparison";

const copy={
 es:{insightTitle:"Conclusiones del gráfico",deepTitle:"Análisis de los datos",insightHint:"Pídeme un análisis más detallado de este gráfico.",chatScope:"Países de la conversación",choosePrevious:"No tengo una comparativa anterior con países identificados. Escribe cuáles quieres comparar.",tooMany:"La comparativa admite hasta cinco países. Indica cuáles quieres mantener.",noInsights:"No hay observaciones en ese intervalo del gráfico para analizar.",title:"Macro AI",sub:"Asistente macroeconómico",open:"Abrir asistente",close:"Cerrar asistente",clear:"Nueva conversación",input:"Pregunta sobre una economía…",send:"Enviar",welcome:"¿Qué quieres analizar?",intro:"Pregunta por las series oficiales, compara países o encuentra máximos y cambios.",context:"Contexto actual",local:"Modo directo · IA no conectada",ready:"Consultas con datos verificables",direct:"Consulta directa · sin consumir cuota de IA",ai:"IA · datos verificables",fallback:"Consulta directa: IA no disponible o límite alcanzado.",loading:"Consultando datos…",unavailable:"No he podido interpretar esa consulta. Indica un país, un indicador y, si quieres, un periodo.",externalFail:"La fuente externa no está disponible en este momento.",empty:"No hay observaciones que coincidan con esta consulta.",matches:"Primer dato que cumple la condición",first:"Primer dato observado, no necesariamente el primer periodo histórico ni una condición continua.",latest:"Último dato observado",series:"Último dato del intervalo",min:"Mínimo observado",max:"Máximo observado",change:"Cambio entre las observaciones inicial y final",rank:"Clasificación · mismo periodo",rankChange:"Clasificación · cambio entre periodos comunes",period:"Periodo",country:"País",value:"Valor",source:"Fuente",missing:"Sin datos",chart:"Gráfico",line:"Líneas",bar:"Barras",table:"Ver datos",hide:"Ocultar datos",csv:"Descargar CSV",concept:"Explicación general de la IA; no es una consulta de datos.",external:"Consulta externa al Banco Mundial",dataDate:"Dataset actualizado",note:"Solo observaciones disponibles; no se rellenan huecos. Importes en USD salvo que se indique otra unidad.",rows:"observaciones",limited:"Vista previa de 25 observaciones; descarga el CSV para ver todas.",error:"No se pudo completar la consulta.",scope:"Cobertura: hasta 10 países en rankings.",start:"Inicio",end:"Fin",rate:"Las consultas se limitan para mantener el servicio gratuito.",noMatch:"No se han encontrado datos que cumplan el umbral en el intervalo.",selectCountry:"Selecciona un país o escríbelo en tu pregunta.",suggest:["¿Desde cuándo superó España el 10% de desempleo?","Compara la deuda pública de España y Alemania desde 2005.","¿Cómo han evolucionado las exportaciones de China y EE. UU.?"]},
 en:{insightTitle:"Chart findings",deepTitle:"Data analysis",insightHint:"Ask me for a deeper analysis of this chart.",chatScope:"Conversation countries",choosePrevious:"There is no previous comparison with identified countries. Specify which countries to compare.",tooMany:"Comparisons support up to five countries. Specify which to keep.",noInsights:"No observations in that chart interval are available for analysis.",title:"Macro AI",sub:"Macroeconomic assistant",open:"Open assistant",close:"Close assistant",clear:"New conversation",input:"Ask about an economy…",send:"Send",welcome:"What would you like to analyse?",intro:"Ask about official series, compare countries or find extremes and changes.",context:"Current context",local:"Direct mode · AI not connected",ready:"Queries with verifiable data",direct:"Direct query · no AI quota used",ai:"AI · verifiable data",fallback:"Direct query: AI unavailable or quota reached.",loading:"Retrieving data…",unavailable:"I could not interpret that query. Include a country, indicator and optionally a period.",externalFail:"The external data source is currently unavailable.",empty:"No observations match this query.",matches:"First observation meeting the condition",first:"First observed period, not necessarily the first historical occurrence or a continuous condition.",latest:"Latest observation",series:"Last observation in range",min:"Observed minimum",max:"Observed maximum",change:"Change between first and last observations",rank:"Ranking · same period",rankChange:"Ranking · change between common periods",period:"Period",country:"Country",value:"Value",source:"Source",missing:"No data",chart:"Chart",line:"Line",bar:"Bar",table:"View data",hide:"Hide data",csv:"Download CSV",concept:"General AI explanation; not a data query.",external:"External World Bank query",dataDate:"Dataset refreshed",note:"Available observations only; gaps are retained. Amounts in USD unless another unit is shown.",rows:"observations",limited:"Preview of 25 observations; download the CSV for all.",error:"Could not complete the query.",scope:"Rankings show up to 10 countries.",start:"Start",end:"End",rate:"Queries are limited to keep the service free.",noMatch:"No observations met the threshold in the interval.",selectCountry:"Select a country or include it in your question.",suggest:["When did Spanish unemployment exceed 10%?","Compare Spain and Germany's public debt since 2005.","Show exports of China and the United States."]},
 zh:{insightTitle:"图表结论",deepTitle:"数据分析",insightHint:"可以继续询问此图表的详细分析。",chatScope:"对话中的国家",choosePrevious:"没有已确定国家的上一项比较，请指定要比较的国家。",tooMany:"最多比较五个国家，请选择保留的国家。",noInsights:"该图表区间没有可分析的观测值。",title:"Macro AI",sub:"宏观经济助手",open:"打开助手",close:"关闭助手",clear:"新对话",input:"询问有关经济的问题…",send:"发送",welcome:"您想分析什么？",intro:"查询官方数据、比较国家、查找极值或变化。",context:"当前上下文",local:"直接查询 · AI 未连接",ready:"可核实数据查询",direct:"直接查询 · 不消耗 AI 配额",ai:"AI · 可核实数据",fallback:"直接查询：AI 不可用或达到限额。",loading:"正在查询数据…",unavailable:"无法理解查询。请指定国家、指标和时间。",externalFail:"外部数据源暂时不可用。",empty:"没有符合查询的观测值。",matches:"首次满足条件的观测值",first:"首次观测值不一定是历史上第一次，也不表示持续满足条件。",latest:"最新观测值",series:"区间内最后观测值",min:"最小观测值",max:"最大观测值",change:"起止观测值的变化",rank:"同一时期排名",rankChange:"共同起止时期的变化排名",period:"时期",country:"国家",value:"数值",source:"来源",missing:"缺少数据",chart:"图表",line:"折线",bar:"柱状",table:"查看数据",hide:"隐藏数据",csv:"下载 CSV",concept:"AI 的一般解释，不是数据查询。",external:"世界银行外部查询",dataDate:"数据更新时间",note:"仅使用可用观测值，保留缺失。金额为美元，除非另有说明。",rows:"观测值",limited:"预览 25 条观测值，下载 CSV 查看全部。",error:"无法完成查询。",scope:"排名最多显示 10 个国家。",start:"起点",end:"终点",rate:"查询限额确保服务免费。",noMatch:"区间内没有达到阈值的观测值。",selectCountry:"请选择或输入国家。",suggest:["西班牙失业率何时超过10%？","比较西班牙和德国自2005年以来的政府债务。","中国和美国出口如何变化？"]}
};
const endpoint=(process.env.NEXT_PUBLIC_MACRO_AI_URL??"").replace(/\/+$/,"");
type Message={role:"user"|"assistant";text?:string;result?:AnalysisResult;breakdown?:TradeBreakdownResult;flows?:AnalysisResult[];hypothesis?:string;insight?:{report:InsightReport;facts:InsightFact[]};mode?:"ai"|"direct"|"fallback"|"concept"};
const inputClass="rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-700";
function valueText(value:number,unit:string,lang:Lang,compact=false){
 const n=new Intl.NumberFormat(lang,{maximumFractionDigits:2,...(compact&&Math.abs(value)>=1e5?{notation:"compact" as const}:{})}).format(value);
 return n+(unit==="%"?"%":unit==="index"||unit==="FX"?"":" "+unit);
}
function Answer({result,lang}:{result:AnalysisResult;lang:Lang}){
 const t=copy[lang],p=result.plan,def=METRICS[p.metric],ranking=p.operation==="rank"||p.operation==="rankChange";
 const shortSeries=p.operation==="series"&&result.observations>1&&result.observations<=25;
 const [chart,setChart]=useState<"line"|"bar">(ranking?"bar":p.chart),[table,setTable]=useState(shortSeries);
 const statNames:Record<string,string[]>={mean:["Media aritmética","Arithmetic mean","算术平均值"],median:["Mediana","Median","中位数"],volatility:["Desviación estándar poblacional","Population standard deviation","总体标准差"],range:["Rango máximo − mínimo","Range max − min","极差"],relativeChange:["Variación porcentual","Percentage change","百分比变化"],thresholdCount:["Periodos que cumplen el umbral","Periods meeting the threshold","符合阈值的时期"]};
 const heading=statNames[p.operation]?.[lang==="es"?0:lang==="en"?1:2]??(p.operation==="threshold"?t.matches:p.operation==="latest"?t.latest:p.operation==="series"?t.series:p.operation==="min"?t.min:p.operation==="max"?t.max:p.operation==="change"?t.change:p.operation==="rank"?t.rank:t.rankChange);
 const change=p.operation==="change"||p.operation==="rankChange";
 const unit=p.operation==="relativeChange"?"%":p.operation==="thresholdCount"?"":(change||p.operation==="volatility"||p.operation==="range")&&(def.unit==="%"||def.unit==="% GDP")?"pp":def.unit;
 const allPoints=result.series.flatMap(s=>s.points.map(v=>({name:s.name,...v}))).sort((a,b)=>a.period.localeCompare(b.period)||a.name.localeCompare(b.name));
 const preview=shortSeries?allPoints:allPoints.slice(-25).reverse();
 const seriesMaps=result.series.map(s=>new Map(s.points.map(v=>[v.period,v])));
 const chartOption:EChartsOption=ranking?{animation:false,grid:{left:8,right:12,top:15,bottom:15,containLabel:true},xAxis:{type:"value",axisLabel:{formatter:v=>valueText(Number(v),unit,lang,true)}},yAxis:{type:"category",inverse:true,data:result.rows.map(r=>r.name),axisLabel:{width:95,overflow:"truncate"}},tooltip:{trigger:"item",renderMode:"richText",formatter:(raw:unknown)=>{const a=raw as {dataIndex:number};const r=result.rows[a.dataIndex];return r?r.name+" · "+r.period+"\n"+valueText(r.value,unit,lang)+"\n"+r.source.name:"";}},series:[{type:"bar",data:result.rows.map(r=>({value:r.value,itemStyle:{color:r.value<0?"#b74444":"#28725d"}})),barMaxWidth:21}]}:{
  animation:false,color:countryColors,grid:{left:6,right:8,top:result.series.length>1?35:18,bottom:24,containLabel:true},
  legend:result.series.length>1?{top:0,type:"scroll",textStyle:{fontSize:10}}:undefined,
  xAxis:{type:"category",data:result.calendar,axisLabel:{hideOverlap:true,fontSize:10}},
  yAxis:{type:"value",axisLabel:{formatter:v=>valueText(Number(v),def.unit,lang,true),fontSize:10},splitLine:{lineStyle:{color:"#e7e5e4",type:"dashed"}}},
  tooltip:{trigger:"axis",renderMode:"richText",confine:true,formatter:(raw:unknown)=>{const a=raw as {dataIndex:number}[];const date=result.calendar[a[0]?.dataIndex];return date?[date,...result.series.map((s,i)=>{const q=seriesMaps[i].get(date);return s.name+": "+(q?valueText(q.value,def.unit,lang)+" · "+q.source.name:t.missing);})].join("\n"):"";}},
  series:result.series.map((s,i)=>({name:s.name,type:chart,connectNulls:false,showSymbol:result.calendar.length<45,symbolSize:4,barMaxWidth:18,data:result.calendar.map(k=>seriesMaps[i].get(k)?.value??null),...(["threshold","thresholdCount"].includes(p.operation)&&p.threshold!=null&&i===0?{markLine:{silent:true,symbol:"none",lineStyle:{color:"#b74444",type:"dashed"},data:[{yAxis:p.threshold}]}}:{})})) as EChartsOption["series"]
 };
 const sources=[...new Map(allPoints.map(q=>[q.source.name+"|"+q.source.url,q.source])).values()];
 const insights=buildInsights(result,lang);
 function download(){const url=URL.createObjectURL(new Blob([resultCsv(result)],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="macro-ai-"+p.metric+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="space-y-3">
  <div><h3 className="text-sm font-semibold text-stone-900">{def.label[lang]}</h3><p className="mt-1 text-xs text-stone-500">{heading}{result.comparisonPeriod?" · "+result.comparisonPeriod:""}{p.operation==="series"&&result.observations>0?" · "+result.observations+" "+t.rows:""}</p></div>
  {!result.rows.length?<p className="text-sm text-stone-600">{p.operation==="threshold"?t.noMatch:t.empty}</p>:<div className="divide-y divide-stone-100 rounded-md border border-stone-200 bg-white">
   {result.rows.map(r=><div key={r.key} className="flex items-start justify-between gap-2 p-2.5"><div><p className="text-xs font-medium text-stone-800">{r.name}</p><p className="text-[11px] text-stone-500">{r.start&&r.end?r.start.period+" → "+r.end.period:r.period}{r.count!=null?" · "+r.count+" "+t.rows:""}</p>{r.start&&r.end&&<p className="text-[11px] text-stone-500">{valueText(r.start.value,def.unit,lang)} → {valueText(r.end.value,def.unit,lang)}</p>}</div><div className="flex items-center gap-1"><span className="font-serif text-lg tabular-nums text-stone-900">{valueText(r.value,unit,lang)}</span>{!r.computed&&<SourceInfo {...r.source} label={t.source}/>}{!r.computed&&r.start&&r.start.source.url!==r.source.url&&<SourceInfo {...r.start.source} label={t.start+" · "+t.source}/>}</div></div>)}
  </div>}
  {p.operation==="threshold"&&<p className="text-xs text-stone-500">{t.first}</p>}
  {result.missing.length>0&&<p className="text-xs text-stone-500">{t.missing}: {result.missing.join(", ")}</p>}
  {allPoints.length>0&&<>{!shortSeries&&<div className="rounded-md border border-stone-200 bg-white p-2"><div className="flex items-center justify-between gap-2 px-1 pt-1"><span className="text-xs font-medium text-stone-600">{t.chart}</span>{!ranking&&<select aria-label={t.chart} className={inputClass} value={chart} onChange={e=>setChart(e.target.value as "line"|"bar")}><option value="line">{t.line}</option><option value="bar">{t.bar}</option></select>}</div><Chart option={chartOption} height={ranking?Math.max(200,result.rows.length*30+35):220}/></div>}
   <div className="flex flex-wrap gap-2"><button type="button" className={inputClass} aria-expanded={table} onClick={()=>setTable(x=>!x)}>{table?t.hide:t.table} <ChevronDown size={12} className="inline"/></button><button type="button" className={inputClass} onClick={download}><Download size={12} className="mr-1 inline"/>{t.csv}</button></div>
   {table&&<div className={(shortSeries?"max-h-[440px]":"max-h-64")+" overflow-auto rounded-md border border-stone-200 bg-white"}><table className="w-full text-xs"><thead className="sticky top-0 bg-stone-100"><tr><th className="p-2 text-left">{t.country}</th><th className="p-2 text-left">{t.period}</th><th className="p-2 text-right">{t.value}</th><th className="p-2">{t.source}</th></tr></thead><tbody>{preview.map(q=><tr key={q.name+"|"+q.period} className="border-t border-stone-100"><td className="p-2">{q.name}</td><td className="p-2 tabular-nums">{q.period}</td><td className="p-2 text-right tabular-nums">{valueText(q.value,def.unit,lang)}</td><td className="p-2 text-center"><SourceInfo {...q.source} label={t.source}/></td></tr>)}</tbody></table>{allPoints.length>25&&<p className="p-2 text-[11px] text-stone-500">{t.limited}</p>}</div>}
   {shortSeries&&<div className="rounded-md border border-stone-200 bg-white p-2"><div className="flex items-center justify-between gap-2 px-1 pt-1"><span className="text-xs font-medium text-stone-600">{t.chart}</span>{!ranking&&<select aria-label={t.chart} className={inputClass} value={chart} onChange={e=>setChart(e.target.value as "line"|"bar")}><option value="line">{t.line}</option><option value="bar">{t.bar}</option></select>}</div><Chart option={chartOption} height={ranking?Math.max(200,result.rows.length*30+35):220}/></div>}
   <div className="flex flex-wrap gap-1 text-[11px] text-stone-500">{sources.map(s=><span key={s.name+s.url} className="inline-flex items-center gap-0.5">{s.name}<SourceInfo {...s} label={t.source}/></span>)}</div>
  </>}
  {insights.summary.length>0&&<div className="rounded-md border border-[#d6e4dc] bg-[#f0f5f1] p-3"><h4 className="flex items-center gap-1.5 text-xs font-semibold text-[#234c3a]"><ChartNoAxesCombined size={14}/>{t.insightTitle}</h4><ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-stone-700">{insights.summary.map(f=><li key={f.id}>{f.text}</li>)}</ul><p className="mt-2 text-[11px] text-stone-500">{t.insightHint}</p></div>}
  <p className="text-[11px] leading-relaxed text-stone-500">{result.external?t.external+" · "+result.external+". ":""}{t.note}{ranking?" "+t.scope:""}</p>
 </div>;
}

function InsightAnswer({report,facts,lang}:{report:InsightReport;facts:InsightFact[];lang:Lang}){
 const t=copy[lang];
 return <div className="space-y-3"><div><h3 className="text-sm font-semibold text-stone-900">{t.deepTitle}</h3><p className="mt-1 text-xs text-stone-500">{report.context}</p></div>{facts.length?<><ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed text-stone-700">{facts.map(f=><li key={f.id}>{f.text}</li>)}</ul><div className="rounded-md bg-[#f0f5f1] p-3 text-xs leading-relaxed text-stone-700">{report.interpretation}</div><p className="text-[11px] text-stone-500">{report.coverage}</p></>:<p className="text-sm text-stone-600">{t.noInsights}</p>}</div>;
}
export function MacroAssistant({data,context}:{data:Dataset|null;context:Context}){
 const lang=context.lang,t=copy[lang];
 const [open,setOpen]=useState(false),[input,setInput]=useState(""),[messages,setMessages]=useState<Message[]>([]),[busy,setBusy]=useState(false);
 const [lastBreakdown,setLastBreakdown]=useState<TradeBreakdownResult>(),[lastFlows,setLastFlows]=useState<AnalysisResult[]>();
 const [lastPlan,setLastPlan]=useState<Plan|undefined>(),[lastResult,setLastResult]=useState<AnalysisResult|undefined>(),[connected,setConnected]=useState<boolean|null>(endpoint?null:false);
 const scroll=useRef<HTMLDivElement>(null),inputRef=useRef<HTMLTextAreaElement>(null),trigger=useRef<HTMLButtonElement>(null),abort=useRef<AbortController|null>(null);
 useEffect(()=>{if(open)inputRef.current?.focus();},[open]);
 useEffect(()=>{if(open)scroll.current?.scrollTo({top:scroll.current.scrollHeight,behavior:"smooth"});},[messages,busy,open]);
 useEffect(()=>{if(!open)return;const listener=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);trigger.current?.focus();}};window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener);},[open]);
 useEffect(()=>()=>abort.current?.abort(),[]);
 const names=context.countries.map(k=>data?.countries.find(c=>c.iso3===k)).filter(Boolean).map(c=>countryDisplayName(c!,lang));
 const currentMetric=METRICS[context.metric]?.label[lang]??context.metric;
 const chatNames=lastPlan?.countries.map(k=>data?.countries.find(c=>c.iso3===k)).filter(Boolean).map(c=>countryDisplayName(c!,lang))??[];
 function clear(){abort.current?.abort();abort.current=null;setMessages([]);setLastPlan(undefined);setLastResult(undefined);setLastBreakdown(undefined);setLastFlows(undefined);setInput("");setBusy(false);inputRef.current?.focus();}
 async function send(question:string){
  const q=question.trim();if(!q||q.length>600||busy||!data)return;
  setInput("");setMessages(m=>[...m,{role:"user",text:q}]);setBusy(true);
  const controller=new AbortController();abort.current=controller;
  const ctx={...context,lastPlan};const selection=resolveCountryContext(q,ctx,data);const trade=tradeIntent(q,ctx,data);const causal=isCausalQuestion(q);const explicit=explicitDataPlan(q,ctx,data);let plan:Plan|null=trade.kind==="plan"?trade.plan:explicit,external:ExternalResult|undefined,mode:Message["mode"]="direct";
  try{
   if(selection.tooMany||selection.missingReference){setMessages(m=>[...m,{role:"assistant",text:selection.tooMany?t.tooMany:t.choosePrevious,mode:"direct"}]);return;}
   if(trade.kind==="unsupportedPeriod"||trade.kind==="country"){setMessages(m=>[...m,{role:"assistant",text:trade.kind==="country"?t.selectCountry:lang==="es"?"El desglose por productos solo está disponible con frecuencia anual.":lang==="en"?"Product categories are only available annually.":"商品分类仅提供年度数据。",mode:"direct"}]);return;}
   if(lastBreakdown&&(trade.kind==="none"||/peso|lider|largest|leading|占比/.test(q.toLowerCase())&&!/desglos|compar|breakdown|compare/.test(q.toLowerCase()))&&(isInsightRequest(q)||causal||/peso|lider|largest|leading|占比/.test(q.toLowerCase()))){
    const year=q.match(/\b20\d\d\b/)?.[0]??lastBreakdown.defaultYear;
    const selected=selection.countries?{...lastBreakdown,countries:lastBreakdown.countries.filter(c=>selection.countries!.includes(c.iso3))}:lastBreakdown;
    const facts=tradeTopCategories(selected,year,lang);
    setMessages(m=>[...m,{role:"assistant",text:facts.length?year+"\n"+facts.map(f=>f.text).join("\n"):t.noInsights,hypothesis:causal?causalHypotheses(lastBreakdown.plan.metric,lang):undefined,mode:"direct"}]);return;
   }
   if(lastFlows&&trade.kind==="none"&&(isInsightRequest(q)||causal)){
    const reports=lastFlows.map(r=>buildInsights(r,lang,q));
    setMessages(m=>[...m,{role:"assistant",text:reports.map(r=>r.context+"\n"+selectInsightFacts(r,q).map(f=>f.text).join("\n")).join("\n\n"),hypothesis:causal?causalHypotheses("tradeBoth",lang):undefined,mode:"direct"}]);return;
   }
   // Follow-up explanations analyze exactly the previous chart, not a fresh invented query.
   if(trade.kind==="none"&&lastResult&&(isInsightRequest(q)||causal)&&(!mentionedMetric(q)||mentionedMetric(q)===lastResult.plan.metric||explicit?.metric===lastResult.plan.metric)&&(!selection.countries||selection.countries.every(k=>lastResult.series.some(s=>s.key===k)))){
    const filtered=selection.countries?.length?{...lastResult,series:lastResult.series.filter(s=>selection.countries!.includes(s.key)),rows:lastResult.rows.filter(r=>selection.countries!.includes(r.key))}:lastResult;
    const report=buildInsights(filtered,lang,q);let facts=selectInsightFacts(report,q);
    if(endpoint&&facts.length>0){
     try{
      const payload=report.facts.slice(0,30).map(f=>({id:f.id,text:f.text.slice(0,450)}));
      const r=await fetch(endpoint+"/insights",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:q,facts:payload}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
      if(!r.ok)throw Error("insights");
      const body=await r.json();if(!Array.isArray(body.ids))throw Error("invalid insights");
      const selected=body.ids.flatMap((id:unknown)=>report.facts.filter(f=>f.id===id)) as InsightFact[];
      if(!selected.length)throw Error("empty insights");
      // Preserve the deterministic first answer (e.g. a requested minimum or gap).
      facts=[...new Map([...facts.slice(0,2),...selected,...facts].map(f=>[f.id,f])).values()].slice(0,10);
      mode="ai";setConnected(true);
     }catch{if(controller.signal.aborted)return;mode="direct";}
    }
    if(!controller.signal.aborted)setMessages(m=>[...m,{role:"assistant",insight:{report,facts},hypothesis:causal?causalHypotheses(filtered.plan.metric,lang):undefined,mode}]);return;
   }
   if(!plan&&causal&&mentionedMetric(q)){plan=explicitDataPlan(q.replace(/por qu[eé]|causas?|razones?|why|causes?|factores|factors/gi,"datos"),ctx,data);}
   if(!plan&&/correlaci[oó]n|correlation|regresi[oó]n|regression|pron[oó]stico|forecast|predicci[oó]n|previsi[oó]n/i.test(q)){setMessages(m=>[...m,{role:"assistant",text:lang==="es"?"Esta operación estadística todavía no está disponible como cálculo verificable. Puedo mostrar las series históricas por separado; no estimaré una correlación, regresión o previsión sin calcularla.":lang==="en"?"This statistical operation is not yet available as a verified calculation. I can show historical series separately; I will not invent correlations, regressions or forecasts.":"此统计操作尚不可进行可核实的计算。可以分别展示历史序列，不会编造相关性、回归或预测。",mode:"direct"}]);return;}
   if(!plan&&endpoint){
    try{
     const r=await fetch(endpoint+"/query",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:q,context:ctx,lockedCountries:selection.countries?.length?selection.countries:undefined}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(25000)])});
     if(!r.ok)throw Error("remote");
     const body=await r.json();const remote=validatePlan(body.plan);
     plan=enforceCountryContext(remote,selection);
     external=body.external;
     if(plan&&external&&!plan.countries.every(k=>external?.series.some(s=>s.key===k)))external=undefined;
     if(!plan)throw Error("invalid plan");mode="ai";setConnected(true);
    }catch{if(controller.signal.aborted)return;mode="fallback";setConnected(false);}
   }
   // A malformed or non-data AI response must never hide an unambiguous factual answer.
   plan=recoverDataPlan(plan,explicit);
   if(!plan)plan=directPlan(q,ctx,data);
   if(plan&&METRICS[plan.metric]?.kind==="external"&&!external&&!["explain","clarify"].includes(plan.operation)&&endpoint){
    try{
     const r=await fetch(endpoint+"/data",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({plan}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(16000)])});
     if(!r.ok)throw Error("external");
     const body=await r.json();external=body.external;
    }catch{if(controller.signal.aborted)return;}
   }
   if(controller.signal.aborted)return;
   if(!plan){setMessages(m=>[...m,{role:"assistant",text:t.unavailable,mode}]);return;}
   if(plan.operation==="explain"||plan.operation==="clarify"){const message=plan.message||t.unavailable,replyMode=plan.operation==="explain"&&!!plan.message.trim()?"concept":mode;setMessages(m=>[...m,{role:"assistant",text:message,mode:replyMode}]);return;}
   if(METRICS[plan.metric]?.kind==="external"&&!external){setMessages(m=>[...m,{role:"assistant",text:t.externalFail,mode}]);return;}
   if(!plan.countries.length&&!["rank","rankChange"].includes(plan.operation)&&!["global","index"].includes(METRICS[plan.metric].kind)){setMessages(m=>[...m,{role:"assistant",text:t.selectCountry,mode}]);return;}
   if(plan.operation==="tradeBreakdown"){
    const breakdown=buildTradeBreakdown(data,plan,lang,(trade.kind==="plan"?trade.category:"")||lastBreakdown?.initialCategory||"");
    setLastPlan(plan);setLastResult(undefined);setLastFlows(undefined);setLastBreakdown(breakdown);setMessages(m=>[...m,{role:"assistant",breakdown,mode}]);return;
   }
   if(plan.operation==="tradeFlows"){
    const flows=executeTradeFlows(data,plan,lang);
    setLastPlan(plan);setLastResult(undefined);setLastBreakdown(undefined);setLastFlows(flows);setMessages(m=>[...m,{role:"assistant",flows,mode}]);return;
   }
   const result=executePlan(data,plan,lang,external);
   setLastPlan(result.plan);setLastResult(result);setLastBreakdown(undefined);setLastFlows(undefined);setMessages(m=>[...m,{role:"assistant",result,hypothesis:causal?causalHypotheses(result.plan.metric,lang):undefined,mode}]);
  }catch{if(!controller.signal.aborted)setMessages(m=>[...m,{role:"assistant",text:t.error,mode}]);}
  finally{if(abort.current===controller){setBusy(false);abort.current=null;}}
 }
 return <>
  <button ref={trigger} aria-label={t.open} title={t.open} onClick={()=>setOpen(x=>!x)} aria-expanded={open} aria-controls="macro-ai-panel" className="fixed bottom-5 right-5 z-40 flex h-12 items-center gap-2 rounded-full bg-[#234c3a] px-4 text-sm font-medium text-white shadow-lg ring-1 ring-white/30 transition hover:bg-[#31634e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#234c3a]"><Bot size={21}/><span>Macro AI</span></button>
  {open&&<aside id="macro-ai-panel" aria-label={t.sub} className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-[460px] flex-col border-l border-stone-200 bg-[#f7f7f3] shadow-2xl">
   <header className="flex items-center gap-3 border-b border-stone-200 bg-white p-4"><span className="grid h-10 w-10 place-items-center rounded-lg bg-[#234c3a] text-white"><Bot size={22}/></span><div className="min-w-0 flex-1"><h2 className="font-serif text-xl text-stone-900">{t.title}</h2><p className="flex items-center gap-1 text-xs text-stone-500"><span className={"h-1.5 w-1.5 rounded-full "+(connected?"bg-emerald-500":"bg-stone-400")}/>{connected?t.ai:connected===null?t.ready:t.local}</p></div><button title={t.clear} aria-label={t.clear} onClick={clear} className="rounded-md p-2 text-stone-500 hover:bg-stone-100"><Trash2 size={17}/></button><button title={t.close} aria-label={t.close} onClick={()=>{setOpen(false);trigger.current?.focus();}} className="rounded-md p-2 text-stone-500 hover:bg-stone-100"><X size={20}/></button></header>
   <div className="border-b border-stone-200 bg-white px-4 py-2 text-xs"><p className="font-medium text-stone-500">{t.context}</p><p className="truncate text-stone-800" title={[currentMetric,...names].join(" · ")}>{[currentMetric,...names,context.period].filter(Boolean).join(" · ")}</p>{chatNames.length>0&&<p className="mt-1 truncate text-[#234c3a]" title={chatNames.join(" · ")}>{t.chatScope}: {chatNames.join(" · ")}</p>}</div>
   <div ref={scroll} role="log" aria-live="polite" className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
    {!messages.length&&<div className="pt-6"><ChartNoAxesCombined size={25} className="mb-3 text-[#234c3a]"/><h3 className="font-serif text-2xl text-stone-900">{t.welcome}</h3><p className="mt-2 text-sm leading-relaxed text-stone-600">{t.intro}</p><div className="mt-5 space-y-2">{t.suggest.map(s=><button key={s} onClick={()=>send(s)} disabled={!data||busy} className="block w-full rounded-md border border-stone-200 bg-white p-3 text-left text-sm text-stone-700 transition hover:border-[#709084] disabled:opacity-50">{s}</button>)}</div></div>}
    {messages.map((m,i)=>m.role==="user"?<div key={i} className="ml-8 rounded-xl rounded-br-sm bg-[#234c3a] px-3 py-2.5 text-sm text-white">{m.text}</div>:<div key={i} className="mr-1 rounded-xl rounded-tl-sm border border-stone-200 bg-white/70 p-3">{m.mode==="fallback"&&<p className="mb-2 text-xs text-amber-700">{t.fallback}</p>}{m.mode==="direct"&&(m.result||m.breakdown||m.flows)&&<p className="mb-2 text-xs text-stone-500">{t.direct}</p>}{m.mode==="concept"&&<p className="mb-1 text-xs text-stone-500">{t.concept}</p>}{m.breakdown?<TradeBreakdownAnswer result={m.breakdown} lang={lang} onSelection={(year,category)=>setLastBreakdown(prev=>prev?.plan===m.breakdown?.plan?{...prev!,defaultYear:year,initialCategory:category}:prev)}/>:m.flows?<div className="space-y-5">{m.flows.map(r=><Answer key={r.plan.metric} result={r} lang={lang}/>)}</div>:m.result?<Answer result={m.result} lang={lang}/>:m.insight?<InsightAnswer {...m.insight} lang={lang}/>:<p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-700">{m.text}</p>}{m.hypothesis&&<p className="mt-3 rounded bg-amber-50 p-3 text-xs leading-relaxed text-stone-700">{m.hypothesis}</p>}{i===messages.length-1&&!busy&&<div className="mt-4 border-t border-stone-200 pt-3 space-y-1.5"><p className="text-xs font-semibold text-stone-600">{lang==="es"?"Siguientes análisis":lang==="en"?"Suggested next analyses":"推荐后续分析"}</p>{suggestedQuestions(lang,lastPlan,lastResult,lastBreakdown).map(q=><button type="button" className="block w-full rounded-md border border-stone-200 bg-white p-2 text-left text-xs text-[#234c3a] hover:border-[#709084]" key={q} onClick={()=>send(q)}>{q}</button>)}</div>}</div>)}
    {busy&&<div className="flex items-center gap-2 text-sm text-stone-500"><LoaderCircle className="animate-spin" size={16}/>{t.loading}</div>}
   </div>
   <footer className="border-t border-stone-200 bg-white p-3"><form onSubmit={e=>{e.preventDefault();void send(input);}} className="flex items-end gap-2 rounded-lg border border-stone-300 bg-white p-2 focus-within:ring-1 focus-within:ring-[#234c3a]"><textarea ref={inputRef} rows={2} maxLength={600} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void send(input);}}} aria-label={t.input} placeholder={t.input} className="min-h-[40px] flex-1 resize-none bg-transparent p-1 text-sm text-stone-800 outline-none" disabled={!data}/><button type="submit" aria-label={t.send} disabled={!input.trim()||busy||!data} className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-[#234c3a] text-white disabled:opacity-40"><Send size={16}/></button></form><p className="mt-2 flex items-center gap-1 text-[11px] text-stone-500"><Info size={12}/>{t.rate}{data?" · "+t.dataDate+" "+data.updatedAt:""}</p></footer>
  </aside>}
 </>;
}
