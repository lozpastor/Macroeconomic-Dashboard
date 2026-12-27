import {METRICS,type Lang,type Point,type ResultSeries} from "./assistant-contract";
import type {AnalysisResult} from "./assistant-engine";

export type InsightFact={id:string;group:"trend"|"extremes"|"compare"|"change"|"gap"|"average"|"coverage";text:string};
export type InsightReport={facts:InsightFact[];summary:InsightFact[];context:string;coverage:string;interpretation:string};
const tr=(lang:Lang,es:string,en:string,zh:string)=>({es,en,zh})[lang];
const norm=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const nums=(lang:Lang,value:number)=>new Intl.NumberFormat(lang,{maximumFractionDigits:2,...(Math.abs(value)>=1e6?{notation:"compact" as const}:{})}).format(value);
const sign=(lang:Lang,n:number)=>(n>0?"+":"")+nums(lang,n);
const deltaUnit=(unit:string)=>unit==="%"||unit==="% GDP"?"pp":unit;
const fmt=(lang:Lang,v:number,unit:string)=>nums(lang,v)+(unit==="%"?"%":unit==="index"||unit==="FX"?"":" "+unit);
const delta=(lang:Lang,v:number,unit:string)=>sign(lang,v)+(deltaUnit(unit)==="%"?"%":deltaUnit(unit)==="index"||deltaUnit(unit)==="FX"?"":" "+deltaUnit(unit));
const ties=(values:{name:string;value:number}[],value:number)=>values.filter(v=>Math.abs(v.value-value)<1e-8).map(v=>v.name).join(" / ");
const sorted=(s:ResultSeries)=>[...s.points].filter(p=>Number.isFinite(p.value)).sort((a,b)=>a.period.localeCompare(b.period));
const extreme=(ps:Point[],max:boolean)=>ps.reduce((a,b)=>max?b.value>a.value?b:a:b.value<a.value?b:a);
export function isInsightRequest(question:string):boolean{
 const s=norm(question);
 return /\b(?:cual|que pais|quien)\b.{0,100}\b(?:mayor|menor|mas alto|mas bajo|subio|bajo|cayo|redujo|aumento|mejor|peor)\b/.test(s)||/insights?|conclusiones?|(?:cual|que|cuanto) (?:es|fue|ha sido) (?:la|el) (?:media|promedio)|promedio del grafico|average of|interpreta|interpretacion|analiz[ae]|analisis (?:del|de la|de este|de esta)|que (?:observas|destaca|concluyes|refleja|significa|explica|paso|ocurrio|se puede (?:sacar|concluir|deducir))|que ideas|que diferencias|que pais (?:ha|se ha) (?:mejorado|empeorado|reducido|aumentado)|cual (?:ha|se ha) (?:mejorado|empeorado)|por que|causas?|razones?|why|what (?:do you|does (?:this|the) chart|stands out|happened)|interpret|analyse|analyze|takeaways?|conclusions?|分析|结论|洞察|为什么/.test(s);
}
function interpretation(metric:string,lang:Lang){
 if(metric==="unemployment"||metric==="unemploymentAnnual")return tr(lang,"Una tasa de desempleo menor significa que una menor proporción de la población activa está desempleada. No equivale por sí sola a más empleo: también importa la participación laboral.","A lower unemployment rate means a smaller share of the labour force is unemployed. It does not by itself prove higher employment: labour-force participation also matters.","较低的失业率表示劳动力中失业者比例较低，但不一定意味着就业增加，还需考虑劳动参与率。");
 if(metric==="cpi"||metric==="cpiCore")return tr(lang,"Una inflación que baja pero sigue siendo positiva indica que los precios continúan aumentando, aunque a menor ritmo. No implica que los precios hayan bajado.","Falling but positive inflation means prices keep rising, just more slowly; it does not mean the price level fell.","通胀下降但仍为正意味着价格继续上涨，只是速度减慢，并不意味着价格水平下降。");
 if(metric==="gdp")return tr(lang,"El crecimiento del PIB es una tasa de variación, no el tamaño de la economía. Un mayor crecimiento no implica un PIB total mayor.","GDP growth is a rate of change, not the size of the economy. Faster growth does not imply a larger total GDP.","GDP增长率不是经济规模。更快的增长不意味着GDP总量更大。");
 if(metric==="publicDebt"||metric==="deficit")return tr(lang,"Los porcentajes del PIB dependen tanto del numerador como del PIB; no equivalen a importes monetarios ni explican por sí solos la sostenibilidad fiscal.","Ratios to GDP depend on both numerator and GDP; they are not monetary amounts or a standalone fiscal-sustainability measure.","占GDP比例同时取决于分子和GDP，并非金额，也不能单独说明财政可持续性。");
 if(metric==="employmentRate")return tr(lang,"La tasa de empleo mide ocupados respecto de la población de referencia, no respecto de la población activa. No es el complemento de la tasa de desempleo.","Employment-to-population uses the reference population, not the labour force. It is not the complement of unemployment.","就业人口比例以参考人口为分母，而非劳动力；它并不是失业率的补数。");
 return tr(lang,"Los resultados describen las observaciones disponibles, no establecen causas ni predicen valores futuros.","These findings describe available observations; they do not establish causes or predict future values.","这些结果描述已有观测值，不证明因果关系或预测未来。");
}

/** Derive every claim from the exact chart's observations, never from model-generated numbers. */
export function buildInsights(result:AnalysisResult,lang:Lang,question=""):InsightReport{
 const metric=METRICS[result.plan.metric],unit=metric.unit, facts:InsightFact[]=[];
 const add=(id:string,group:InsightFact["group"],text:string)=>facts.push({id,group,text});
 const q=norm(question);
 const years=[...q.matchAll(/\b(20\d\d)\b/g)].map(m=>m[1]);
 const start=years.length===1&&/\b(?:hasta|antes de|before|until)\b/.test(q)?"":years[0]??"";
 const end=years[1]??(years.length===1&&/\b(?:desde|a partir de|despues de|since|after|from)\b/.test(q)?"":years[0]??"");
 const inRange=(p:Point)=>(!start||p.period.slice(0,4)>=start)&&(!end||p.period.slice(0,4)<=end);
 const series=result.series.map(s=>({...s,points:sorted(s).filter(inRange)})),active=series.filter(s=>s.points.length);
 const range=active.flatMap(s=>s.points.map(p=>p.period)).sort();
 const ranking=!years.length&&(result.plan.operation==="rank"||result.plan.operation==="rankChange");
 const context=metric.label[lang]+(range.length?" · "+range[0]+(range.at(-1)!==range[0]?" → "+range.at(-1):""):"");
 const coverage=tr(lang,
  "Análisis descriptivo de los datos del gráfico. No se pueden demostrar causas con estas series.",
  "Descriptive analysis of the chart data. These series cannot establish causes.",
  "基于图表数据的描述性分析，不能证明因果关系。");
 if(!active.length)return {facts,summary:[],context,coverage,interpretation:interpretation(result.plan.metric,lang)};
 if(ranking&&result.rows.length>1){
  const values=result.rows.map(r=>({name:r.name,value:r.value}));
  const max=Math.max(...values.map(v=>v.value)),min=Math.min(...values.map(v=>v.value));
  const u=result.plan.operation==="rankChange"?deltaUnit(unit):unit;
  const period=result.rows[0].start&&result.rows[0].end?result.rows[0].start.period+" → "+result.rows[0].end.period:result.rows[0].period;
  add("rank_extremes","compare",tr(lang,`En la clasificación (${period}), el valor mayor es ${ties(values,max)} (${fmt(lang,max,u)}) y el menor es ${ties(values,min)} (${fmt(lang,min,u)}).`,`In the ranking (${period}), the highest is ${ties(values,max)} (${fmt(lang,max,u)}) and lowest is ${ties(values,min)} (${fmt(lang,min,u)}).`,`排名（${period}）中，最高为${ties(values,max)}（${fmt(lang,max,u)}），最低为${ties(values,min)}（${fmt(lang,min,u)}）。`));
  add("rank_gap","gap",tr(lang,`La diferencia entre los extremos de la clasificación es ${fmt(lang,max-min,deltaUnit(u))}.`,`The gap between ranking extremes is ${fmt(lang,max-min,deltaUnit(u))}.`,`排名极差为${fmt(lang,max-min,deltaUnit(u))}。`));
 }
 const chosen=series.length>1&&series.every(s=>s.points.length);
 const maps=series.map(s=>new Map(s.points.map(p=>[p.period,p.value])));
 const common=chosen?[...maps[0].keys()].filter(p=>maps.every(m=>m.has(p))).sort():[];
 if(common.length){
  const last=common.at(-1)!,first=common[0],values=series.map((s,i)=>({name:s.name,value:maps[i].get(last)!}));
  const max=Math.max(...values.map(v=>v.value)),min=Math.min(...values.map(v=>v.value)),gap=max-min;
  add("common_latest","compare",tr(lang,`En el último periodo comparable (${last}), ${ties(values,max)} registra el valor más alto (${fmt(lang,max,unit)}) y ${ties(values,min)} el más bajo (${fmt(lang,min,unit)}). La diferencia es de ${fmt(lang,gap,deltaUnit(unit))}.`,`At the latest shared period (${last}), ${ties(values,max)} is highest (${fmt(lang,max,unit)}) and ${ties(values,min)} lowest (${fmt(lang,min,unit)}). The gap is ${fmt(lang,gap,deltaUnit(unit))}.`,`最近共同期（${last}），${ties(values,max)}最高（${fmt(lang,max,unit)}），${ties(values,min)}最低（${fmt(lang,min,unit)}），差距为${fmt(lang,gap,deltaUnit(unit))}。`));
  if(first!==last){
   const changes=series.map((s,i)=>({name:s.name,value:maps[i].get(last)!-maps[i].get(first)!}));
   const high=Math.max(...changes.map(v=>v.value)),low=Math.min(...changes.map(v=>v.value));
   if((result.plan.metric==="unemployment"||result.plan.metric==="unemploymentAnnual")&&low<0)add("unemployment_decline","change",tr(lang,`La mayor reducción del desempleo entre ${first} y ${last} corresponde a ${ties(changes,low)}: ${delta(lang,low,unit)}. Es una comparación en puntos porcentuales, no un porcentaje de reducción.`,`The largest fall in unemployment from ${first} to ${last} was ${ties(changes,low)}: ${delta(lang,low,unit)}. This is measured in percentage points, not a percent reduction.`,`从${first}到${last}失业率下降最多的是${ties(changes,low)}：${delta(lang,low,unit)}，单位为百分点而非下降百分比。`));
   add("common_change","change",tr(lang,`Entre ${first} y ${last}, el mayor cambio numérico fue el de ${ties(changes,high)} (${delta(lang,high,unit)}) y el menor el de ${ties(changes,low)} (${delta(lang,low,unit)}).`,`From ${first} to ${last}, the largest numerical change was ${ties(changes,high)} (${delta(lang,high,unit)}) and the smallest was ${ties(changes,low)} (${delta(lang,low,unit)}).`,`从${first}到${last}，最大数值变化是${ties(changes,high)}（${delta(lang,high,unit)}），最小是${ties(changes,low)}（${delta(lang,low,unit)}）。`));
   const initial=maps.map(m=>m.get(first)!),initialGap=Math.max(...initial)-Math.min(...initial),changeGap=gap-initialGap;
   const verb=changeGap<-1e-8?tr(lang,"se redujo","narrowed","缩小"):changeGap>1e-8?tr(lang,"se amplió","widened","扩大"):tr(lang,"se mantuvo","stayed unchanged","保持不变");
   add("common_gap","gap",tr(lang,`La brecha entre el mayor y el menor valor ${verb}: ${fmt(lang,initialGap,deltaUnit(unit))} en ${first} frente a ${fmt(lang,gap,deltaUnit(unit))} en ${last}.`,`The range between highest and lowest ${verb}: ${fmt(lang,initialGap,deltaUnit(unit))} in ${first} versus ${fmt(lang,gap,deltaUnit(unit))} in ${last}.`,`最大值与最小值的差距${verb}：${first}为${fmt(lang,initialGap,deltaUnit(unit))}，${last}为${fmt(lang,gap,deltaUnit(unit))}。`));
  }
 }else if(series.length>1){
  add("no_common","coverage",tr(lang,"No hay un periodo común con observaciones para todos los países. No se comparan valores de fechas distintas.","There is no shared period for all countries. Values from different dates are not compared.","所有国家没有共同观测期，因此不比较不同日期的值。"));
 }
 for(const s of active){
  const ps=s.points,first=ps[0],last=ps.at(-1)!,min=extreme(ps,false),max=extreme(ps,true),mean=ps.reduce((n,p)=>n+p.value,0)/ps.length;
  const key=s.key.replace(/[^a-zA-Z0-9_-]/g,"_");
  if(ps.length>1){
   add(key+"_trend","trend",tr(lang,`${s.name}: pasó de ${fmt(lang,first.value,unit)} en ${first.period} a ${fmt(lang,last.value,unit)} en ${last.period} (${delta(lang,last.value-first.value,unit)}).`,`${s.name}: moved from ${fmt(lang,first.value,unit)} in ${first.period} to ${fmt(lang,last.value,unit)} in ${last.period} (${delta(lang,last.value-first.value,unit)}).`,`${s.name}：从${first.period}的${fmt(lang,first.value,unit)}变为${last.period}的${fmt(lang,last.value,unit)}（${delta(lang,last.value-first.value,unit)}）。`));
   add(key+"_extremes","extremes",tr(lang,`${s.name}: mínimo observado ${fmt(lang,min.value,unit)} (${min.period}); máximo observado ${fmt(lang,max.value,unit)} (${max.period}).`,`${s.name}: observed low ${fmt(lang,min.value,unit)} (${min.period}); high ${fmt(lang,max.value,unit)} (${max.period}).`,`${s.name}：最低观测值${fmt(lang,min.value,unit)}（${min.period}），最高${fmt(lang,max.value,unit)}（${max.period}）。`));
   add(key+"_average","average",tr(lang,`${s.name}: media aritmética de ${ps.length} observaciones disponibles: ${fmt(lang,mean,unit)} (no es otra estimación oficial).`,`${s.name}: arithmetic mean of ${ps.length} available observations: ${fmt(lang,mean,unit)} (not another official estimate).`,`${s.name}：${ps.length}个可用观测值的算术平均值为${fmt(lang,mean,unit)}（不是另一官方估计）。`));
  }else add(key+"_single","trend",tr(lang,`${s.name}: solo una observación, ${fmt(lang,last.value,unit)} (${last.period}); no permite medir una tendencia.`,`${s.name}: only one observation, ${fmt(lang,last.value,unit)} (${last.period}); no trend can be measured.`,`${s.name}：只有一个观测值，${fmt(lang,last.value,unit)}（${last.period}），无法测量趋势。`));
 }
 const observedEnd=range.at(-1),requestedEnd=end||result.plan.to;
 if(requestedEnd&&observedEnd&&observedEnd.slice(0,4)<requestedEnd.slice(0,4))add("end_coverage","coverage",tr(lang,`El último dato mostrado es ${observedEnd}; el año solicitado ${requestedEnd} aún no está cubierto por estas observaciones.`,`The last shown observation is ${observedEnd}; the requested year ${requestedEnd} is not yet covered.`,`最新显示观测值为${observedEnd}，尚未覆盖所请求的${requestedEnd}。`));
 if(series.some(s=>!s.points.length))add("missing","coverage",tr(lang,`Sin observaciones para: ${series.filter(s=>!s.points.length).map(s=>s.name).join(", ")}.`,`No observations for: ${series.filter(s=>!s.points.length).map(s=>s.name).join(", ")}.`,`缺少观测值：${series.filter(s=>!s.points.length).map(s=>s.name).join("、")}。`));
 const picks=ranking?["rank_extremes","rank_gap"]:series.length>1?["common_latest","unemployment_decline","common_change","common_gap","no_common"]:facts.filter(f=>["trend","extremes"].includes(f.group)).map(f=>f.id);
 const initial=picks.flatMap(id=>facts.filter(f=>f.id===id));
 const summary=[...initial,...facts.filter(f=>f.group==="coverage"&&!picks.includes(f.id)),...facts.filter(f=>f.group==="trend"&&!picks.includes(f.id))].slice(0,3);
 return {facts,summary,context,coverage,interpretation:interpretation(result.plan.metric,lang)};
}
/** Relevance ordering when inference is unavailable; explicit questions retain the matching facts. */
export function selectInsightFacts(report:InsightReport,question:string):InsightFact[]{
 const s=norm(question);
 const group=/media|promedio|average|mean|平均/.test(s)?"average":/brecha|diferencia|convergen|divergen|gap|difference|差距/.test(s)?"gap":/maxim|minim|pico|highest|lowest|peak|最高|最低/.test(s)?"extremes":/subid|bajad|reduc|aument|mejor|peor|chang|declin|increas|变化|下降|增加/.test(s)?"change":/mayor|menor|mas alto|mas bajo|highest|lowest|最[高低]/.test(s)?"compare":null;
 const priority=group?report.facts.filter(f=>f.group===group):report.summary;
 const rest=report.facts.filter(f=>f.group!=="average");
 return [...new Map([...priority,...rest].map(f=>[f.id,f])).values()].slice(0,10);
}
