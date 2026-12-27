import {METRICS,emptyPlan,validatePlan,type Plan,type Context,type Point,type ResultSeries,type ExternalResult,type Lang} from "./assistant-contract";
import type {CountryRow,Dataset,TradePeriodRec} from "./dataset";
import type {MetricKey} from "./demo-data";
import {globalSeriesAt} from "./dataset";
import {countryDisplayName,historicalPeriods} from "./comparison";
import {observationSource} from "./gapfill";
import {goodsTradeSource} from "./official-backfill";
import {tradeCategorySeries} from "./comparison-trade";
const wb={name:"World Bank WDI",url:"https://data.worldbank.org"},oecd={name:"OECD",url:"https://data-explorer.oecd.org"},market={name:"Yahoo Finance",url:"https://finance.yahoo.com"};
const sourceFor=(c:CountryRow,metric:string,frequency:string,period:string)=>observationSource(c,metric,period)??(frequency==="A"?wb:metric==="riskPremium"||metric==="countryRisk"?{name:"Derived from OECD bond yields",url:"https://data-explorer.oecd.org"}:oecd);
const norm=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const aliases:Record<string,string[]>={ESP:["españa","espanola","espanol","spain","spanish","西班牙"],USA:["ee. uu.","eeuu","estados unidos","estadosunidos","estadounidense","united states","usa","美国"],GBR:["reino unido","uk","united kingdom","英国"],DEU:["alemania","germany","alemana","aleman","german","德国"],CHN:["china","chinese","中国"],FRA:["francia","france","frances","francesa","法国"],ITA:["italia","italy","italiano","italiana","意大利"]};
const match=(s:string,term:string)=>{const a=norm(term);return /[\u3400-\u9fff]/.test(a)?s.includes(a):new RegExp("(^|[^a-z0-9])"+a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)").test(s)};
const rules:[string,string[]][]=[
 ["employmentRate",["tasa de empleo","employment rate","employment-to-population","就业率"]],["unemployment",["desempleo","paro","unemployment","失业"]],
 ["cpiCore",["ipc subyacente","inflacion subyacente","core inflation","core cpi","核心通胀"]],["cpi",["inflacion","ipc","inflation","cpi","通胀"]],
 ["gdpPerCapita",["pib per capita","gdp per capita","人均gdp"]],["nominalGDP",["pib nominal","nominal gdp","名义gdp"]],["gdp",["pib","gdp","国内生产总值"]],
 ["publicDebt",["deuda","debt","债务"]],["deficit",["deficit","saldo publico","fiscal balance","赤字"]],["industrial",["produccion industrial","industrial production","工业生产"]],
 ["retail",["ventas minoristas","retail","零售"]],["cci",["confianza","confidence","信心"]],["bondYield",["bono","bond yield","国债收益率"]],
 ["riskPremium",["prima de riesgo","risk premium","利差"]],["tradeBalance",["balanza comercial","trade balance","贸易差额"]],
 ["exports",["exportaciones","exportacion","exports","出口"]],["imports",["importaciones","importacion","imports","进口"]],
 ["population",["poblacion","population","人口"]],["lifeExpectancy",["esperanza de vida","life expectancy","预期寿命"]],
 ["fedRate",["fed","federal funds","美联储"]],["ecbRate",["bce","ecb","欧洲央行"]],["oilBrent",["brent"]],["oilWti",["wti"]],["exchangeRate",["tipo de cambio","exchange rate","汇率"]]
];
const metricMatches=(s:string)=>rules.filter(([,words])=>words.some(w=>match(s,w))).map(([key])=>key);
export function mentionedMetric(question:string){return metricMatches(norm(question))[0];}
const countryMatches=(s:string,context:Context,data:Dataset)=>data.countries.filter(c=>[c.name,countryDisplayName(c,context.lang),...(aliases[c.iso3]??[])].some(n=>n.length>=3&&match(s,n))).map(c=>c.iso3);
export const matchedCountryCodes=(question:string,context:Context,data:Dataset)=>countryMatches(norm(question),context,data);
export function countryEditKind(question:string):"add"|"remove"|null{
 const s=norm(question);
 // Imperatives and explicit edit requests, not "what does Spain add to GDP?"
 const remove=/\b(?:quita|quitar|quitame|elimina|eliminar|eliminame|excluye|excluir|retira|remove|exclude|drop)\b|移除|排除|去掉/.test(s);
 const add=/\b(?:anade|anadir|anademe|agrega|agregar|agregame|incluye|incluir|incluyeme|incorpora|incorporar|mete|meteme|suma|sumar|add|include|insert)\b|加入|添加|加上/.test(s);
 return remove?"remove":add?"add":null;
}
// The conversation selection takes precedence over unrelated dashboard filters.
export type CountryContext={countries:string[]|null;missingReference:boolean;tooMany:boolean;followup:boolean};
export function resolveCountryContext(question:string,context:Context,data:Dataset):CountryContext{
 const s=norm(question).trim().replace(/^[¿¡]+/,"");
 const found=countryMatches(s,context,data);
 const previous=context.lastPlan?.countries.length?context.lastPlan.countries:context.countries;
 const reference=/\b(?:estos|esas|esos|dichos|mismos|anteriores|los de antes|los anteriores|entre ellos|entre si|ellos|ellas|los tres|los dos|los cinco|los cuatro|same countries|these countries|those countries|them|previous countries|same ones)\b|这些国家|刚才|同样的国家|它们/.test(s);
 const add=countryEditKind(question)==="add";
 const remove=countryEditKind(question)==="remove"&&found.length>0;
 const newScope=/\b(?:todos los paises|todas las economias|del mundo|mundial|global|ranking mundial|all countries|worldwide|global ranking|que paises|which countries|paises con mas|paises con menos|paises de europa|paises de asia|paises de africa|paises de america|paises de oceania|european countries|asian countries|top\s+\d+)\b|全球|所有国家/.test(s);
 const followup=reference||add||remove||!!context.lastPlan&&found.length===0&&!newScope;
 let countries:string[]|null=null;
 if(add&&found.length) countries=[...new Set([...previous,...found])];
 else if(remove) countries=previous.filter(k=>!found.includes(k));
 else if(found.length) countries=found;
 else if((reference||!newScope)&&previous.length) countries=[...previous];
 return {countries,missingReference:(reference||remove||add)&&!countries?.length,tooMany:!!countries&&countries.length>5,followup};
}
/** A validated model plan cannot introduce new countries into a scoped chat query. */
export function enforceCountryContext(plan:Plan|null,selection:CountryContext):Plan|null{
 if(!plan||["explain","clarify"].includes(plan.operation)||selection.countries===null||["global","index"].includes(METRICS[plan.metric]?.kind))return plan;
 return validatePlan({...plan,countries:selection.countries,scope:""});
}
const conceptual=(s:string)=>/^(?:que es|que significa|como se calcula|what is|what does|define|explain|什么是|解释)\b|\b(?:por que|why|causas?|razones?|pronostic[oa]|forecast|prediccion|correlacion|correlation|regresion|regression)\b/.test(s);
export function directPlan(question:string,context:Context,data:Dataset):Plan|null{
 const s=norm(question).trim().replace(/^[¿¡]+/,"");
 let metric=metricMatches(s)[0]??Object.keys(METRICS).find(k=>match(s,k));
 const explicitMetric=!!metric;
 const matchedCountries=countryMatches(s,context,data);
 const selection=resolveCountryContext(question,context,data);
 if(selection.tooMany||selection.missingReference)return null;
 const hasRequest=/evolu|compar|graf|histor|cuando|desde|hasta|super|mayor|menor|inferior|por encima|por debajo|ultimo|actual|latest|history|trend|chart|when|above|below|highest|lowest|first|rank|cambio|reduc|aument|media|promedio|mediana|volatil|desviacion|rango|cuantos|cuantas|average|median|mean|standard deviation|range|how many|percent change|最高|最低|图|比较|变化|以来/.test(s)||matchedCountries.length>0;
 if(conceptual(s)||!metric&&!hasRequest&&!(context.lastPlan&&/\b20\d\d\b/.test(s)))return null;
 metric??=context.lastPlan?.metric||context.metric;
 if(!Object.hasOwn(METRICS,metric))return null;
 const def=METRICS[metric];
 let frequency=context.lastPlan?.metric===metric&&def.freqs.includes(context.lastPlan.frequency)?context.lastPlan.frequency:(!explicitMetric||context.metric===metric)&&def.freqs.includes(context.frequency)?context.frequency:def.freqs[0];
 if(/trimestr|quarter|季度/.test(s)&&def.freqs.includes("Q"))frequency="Q";
 if(/mensual|monthly|月度/.test(s)&&def.freqs.includes("M"))frequency="M";
 if(/anual|annual|年度/.test(s)&&def.freqs.includes("A"))frequency="A";
 // Annual unemployment is a different indicator; never silently substitute.
 if(metric==="unemployment"&&/tasa anual|desempleo anual|annual unemployment/.test(s)){metric="unemploymentAnnual";frequency="A";}
 const scope=/europa|europe|欧洲/.test(s)?"Europe":/asia|亚洲/.test(s)?"Asia":"";
 const countries=selection.countries??[];
 if(countries.length>5)return null;
 const dates=[...s.matchAll(/\b(20\d\d(?:-(?:0[1-9]|1[0-2])(?:-\d\d)?|-q[1-4])?)\b/g)].map(m=>m[1].toUpperCase());
 // Named months are exact observations, not the complete year.
 const months=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
 const namedMonth=s.match(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+(?:de\s+)?(20\d\d)\b/);
 if(namedMonth&&dates.length===1&&def.freqs.includes("M")){dates[0]=namedMonth[2]+"-"+String(months.indexOf(namedMonth[1])+1).padStart(2,"0");frequency="M";}
 if(dates.length===1&&dates[0].length===7&&def.freqs.includes("M")&&!dates[0].includes("Q"))frequency="M";
 if(dates.length===1&&dates[0].includes("Q")&&def.freqs.includes("Q"))frequency="Q";
 const threshold=s.match(/(?:super(?:o|ar|ior(?:\s+a)?|a)|mayor(?:\s+que|\s+a)?|por encima de|inferior(?:\s+a)?|menor(?:\s+que|\s+a)?|por debajo de|above|below|over|under|>)\s*(\d+(?:[.,]\d+)?)/);
 const symbol=s.match(/([<>]=?)\s*(-?\d+(?:[.,]\d+)?)/);
 const comparison=/super|mayor|por encima|inferior|menor|por debajo|above|below|over|under|exceed|超过|低于/;
 const numeric=symbol?.[2]??(comparison.test(s)?s.match(/(-?\d+(?:[.,]\d+)?)\s*%/)?.[1]??threshold?.[1]:undefined);
 const rank=/\b(top|ranking|rank|que paises|which countries|paises con mas|paises con menos)\b/.test(s);
 const change=/reduc|disminu|aument|variacion|cambio|declin|increas|decreas|change/.test(s)&&!numeric;
 const countThreshold=!!numeric&&/cuantos|cuantas|numero de|how many|count|多少/.test(s);
 const stat=/\b(?:mediana|median)\b|中位数/.test(s)?"median":/\b(?:volatilidad|desviacion estandar|standard deviation|volatility)\b|波动率/.test(s)?"volatility":/\b(?:rango|amplitud|range)\b|极差/.test(s)?"range":/\b(?:media|promedio|average|mean)\b|平均/.test(s)?"mean":/variacion porcentual|cambio porcentual|crecimiento porcentual|percentage change|percent change|relative change|百分比变化/.test(s)?"relativeChange":null;
 const op= countThreshold?"thresholdCount":numeric?"threshold":stat??(rank&&change?"rankChange":rank?"rank":/maxim|highest|peak|最高/.test(s)?"max":/minim|lowest|最低/.test(s)?"min":change?"change":/ultimo|actual|latest|now|最新/.test(s)?"latest":context.lastPlan&&matchedCountries.length&&!rules.some(([,w])=>w.some(a=>match(s,a)))&&!dates.length?context.lastPlan.operation:"series");
 if(["explain","clarify"].includes(op))return null;
 if(!["global","index"].includes(def.kind)&&!countries.length&&!rank)return null;
 const inherited=!dates.length&&context.lastPlan&&op!=="latest"&&(selection.followup||matchedCountries.length&&!explicitMetric)?context.lastPlan:undefined;
 const from=dates[0]??inherited?.from??"";
 const to=dates[1]??(dates.length===1&&!/desde|a partir|since|from|以来/.test(s)?dates[0]:"")??"";
 const operator=(symbol?.[1]??(/inferior|menor|por debajo|below|under|低于/.test(s)?"<":">")) as Plan["operator"];
 return validatePlan(emptyPlan({metric,frequency,operation:op,countries:rank&&selection.countries===null?[]:countries,from:from||"",to:to||inherited?.to||"",scope:selection.countries?.length?"":scope,sort:/reduc|disminu|menor|menos|lowest|declin|decreas/.test(s)?"asc":"desc",operator:numeric?operator:inherited?.operator??">",threshold:numeric?Number(numeric.replace(",",".")):inherited?.threshold??null,chart:rank||/barra|bar chart/.test(s)?"bar":"line"}));
}
/** Only bypass the model for explicitly specified, unambiguous factual requests.
 *  More complex reasoning, follow-ups and unsupported operations still go to AI. */
export function explicitDataPlan(question:string,context:Context,data:Dataset):Plan|null{
 const s=norm(question).trim().replace(/^[¿¡]+/,"");
 if(conceptual(s)||/\b(?:diferencia|difference|relacion|relationship|ratio|proporcion|porcentaje del|respecto a|vs[.]? el|desglos[ea]|breakdown)\b/.test(s))return null;
 const matches=metricMatches(s);
 // Specific terms contain general terms (e.g. IPC subyacente and IPC).
 const keys=matches.filter(k=>!(k==="cpi"&&matches.includes("cpiCore"))&&!(k==="gdp"&&(matches.includes("gdpPerCapita")||matches.includes("nominalGDP")))&&!(k==="bondYield"&&matches.includes("riskPremium")));
 const selection=resolveCountryContext(question,context,data);
 if(keys.length===0&&context.lastPlan&&selection.followup&&selection.countries?.length&&(/\b20\d\d\b/.test(s)||/\b(?:anade|anadir|agrega|agregar|incluye|quita|elimina|excluye|add|remove|exclude|desde|hasta|entre|compar|mismos|estos|media|promedio|mediana|volatilidad|rango|cuantos|cuantas|average|mean|median|volatility|range|variacion|cambio|evolucion|history|change)\b|加入|排除|比较/.test(s))){
  if(selection.tooMany||selection.missingReference)return null;
  return directPlan(question,context,data);
 }
 if(keys.length!==1)return null;
 if(selection.tooMany||selection.missingReference)return null;
 if(!selection.countries?.length&&!["global","index"].includes(METRICS[keys[0]].kind))return null;
 // An actual date, a threshold, or an explicit data request is required.
 if(!/media|promedio|mediana|volatil|desviacion|rango|average|median|mean|standard deviation|range|cuantos|cuantas|\b20\d\d\b|valores?|datos?|cual(?:es)?|cuant[oa]s?|evolu|muestr|compar|histor|graf|ultimo|actual|super|inferior|when|what|how much|values?|data|show|compare|latest|history|trend|chart|above|below|exceed|数据|多少|变化|比较|历史|超过/.test(s))return null;
 if(/\b(?:exportaciones|importaciones|exports|imports)\s+(?:de|of)\s+(?:maquinaria|coches|automoviles|combustibles|alimentos|petroleo|machinery|cars|fuel|food|oil)\b/.test(s))return null;
 const plan=directPlan(question,context,data);
 // Ambiguous month/quarter descriptions or more than two years must be interpreted by AI.
 if(!plan||[...s.matchAll(/\b20\d\d\b/g)].length>2||/\b(?:primer|segundo|tercer|cuarto) trimestre\b/.test(s))return null;
 return plan;
}
export function recoverDataPlan(remote:Plan|null,direct:Plan|null):Plan|null{
 return direct&&(!remote||remote.operation==="explain"||remote.operation==="clarify")?direct:remote;
}
export type SummaryRow={name:string;key:string;period:string;value:number;source:Point["source"];start?:Point;end?:Point;count?:number;computed?:boolean};
export type AnalysisResult={plan:Plan;series:ResultSeries[];rows:SummaryRow[];calendar:string[];comparisonPeriod?:string;missing:string[];external?:string;firstObserved:boolean;observations:number};
const bounded=(period:string,bound:string,upper:boolean)=>{
 if(!bound)return true;
 const compared=period.slice(0,bound.length);
 return upper?compared<=bound:compared>=bound;
};
const within=(p:string,plan:Plan)=>bounded(p,plan.from,false)&&bounded(p,plan.to,true);
function observations(c:CountryRow,data:Dataset,plan:Plan):Point[]{
 const d=METRICS[plan.metric];let h:Record<string,number>={};let source=(p:string)=>sourceFor(c,plan.metric,plan.frequency,p);
 if(d.kind==="trade"){
  const k=({tradeBalance:"balShare"} as Record<string,string>)[plan.metric]??plan.metric;
  h=Object.fromEntries(Object.entries(c.tradeAnnual??{}).map(([p,r])=>[p,k==="balanceValue"?r.exports-r.imports:r[k as keyof TradePeriodRec]]));
  source=p=>c.tradeAnnualSources?.[p]??wb;
 }else if(d.kind==="product"){
  const [category,flow]=plan.metric.split("_");h=tradeCategorySeries(c,category,flow as "exports"|"imports");source=p=>goodsTradeSource(c,p);
 }else if(d.kind==="fx"){h=data.global.fx[c.currency??""]??{};source=()=>({name:"ECB / Frankfurter",url:"https://frankfurter.dev"});}
 else h=c.series[plan.metric as MetricKey]?.[plan.frequency]??{};
 return Object.entries(h).filter(([p,v])=>Number.isFinite(v)&&within(p,plan)).sort(([a],[b])=>a.localeCompare(b)).map(([period,value])=>({period,value,source:source(period)}));
}
const compare=(v:number,op:Plan["operator"],n:number)=>op===">"?v>n:op===">="?v>=n:op==="<"?v<n:v<=n;
function sharedPeriod(series:ResultSeries[],fromEnd:boolean,requireAll:boolean):string|undefined{
 const counts=new Map<string,number>();for(const s of series)for(const p of s.points)counts.set(p.period,(counts.get(p.period)??0)+1);
 const max=Math.max(0,...counts.values()),min=requireAll?series.length:Math.max(1,Math.ceil(max*.5));
 return [...counts].filter(([,n])=>n>=min).map(([p])=>p).sort().at(fromEnd?-1:0);
}
export function executePlan(data:Dataset,plan:Plan,lang:Lang,external?:ExternalResult):AnalysisResult{
 const p=validatePlan(plan);if(!p)throw Error("Invalid query plan");const d=METRICS[p.metric];if(!d||["explain","clarify","tradeBreakdown","tradeFlows"].includes(p.operation))throw Error("No numeric query");
 const ranking=["rank","rankChange"].includes(p.operation);
 const selected=p.countries.length?p.countries.flatMap(key=>{const c=data.countries.find(x=>x.iso3===key);return c?[c]:[];}):data.countries.filter(c=>ranking&&(!p.scope||c.continent===p.scope));
 if(!ranking&&p.countries.length===0&&!["global","index"].includes(d.kind))throw Error("Choose a country");
 let series:ResultSeries[];
 if(d.kind==="external"){
  if(!external)throw Error("External data unavailable");
  series=selected.map(c=>({key:c.iso3,name:countryDisplayName(c,lang),points:(external.series.find(s=>s.key===c.iso3)?.points??[]).filter(v=>Number.isFinite(v.value)&&within(v.period,p)).sort((a,b)=>a.period.localeCompare(b.period))}));
 }else if(d.kind==="global"||d.kind==="index"){
  const source=d.kind==="index"||p.metric.startsWith("oil")?market:p.metric==="fedRate"?{name:"Federal Reserve FRED",url:"https://fred.stlouisfed.org/series/FEDFUNDS"}:{name:"ECB",url:"https://data.ecb.europa.eu"};
  series=[{key:p.metric,name:d.label[lang],points:Object.entries(globalSeriesAt(data.global,d.globalKey!,p.frequency)).filter(([k,v])=>Number.isFinite(v)&&within(k,p)).sort(([a],[b])=>a.localeCompare(b)).map(([period,value])=>({period,value,source}))}];
 }else series=selected.map(c=>({name:countryDisplayName(c,lang),key:c.iso3,points:observations(c,data,p)}));
 const missing=[...p.countries.filter(c=>!selected.some(s=>s.iso3===c)&&!["global","index"].includes(d.kind)),...series.filter(s=>!s.points.length).map(s=>s.name)];
 const active=series.filter(s=>s.points.length);
 const sameEnd=ranking?sharedPeriod(active,true,p.countries.length>0):undefined;
 const sameStart=p.operation==="rankChange"?sharedPeriod(active,false,p.countries.length>0):undefined;
 let rows:SummaryRow[]=[];
 for(const s of active){
  const first=s.points[0],last=s.points.at(-1)!;
  let point=last, start:Point|undefined,end:Point|undefined,count:number|undefined,computed:number|undefined;
  if(p.operation==="threshold"||p.operation==="thresholdCount"){const matches=s.points.filter(x=>compare(x.value,p.operator,p.threshold!));if(p.operation==="thresholdCount"){computed=matches.length;count=s.points.length;}else{if(!matches.length)continue;point=matches[0];count=matches.length;}}
  if(p.operation==="max"||p.operation==="min")point=s.points.reduce((best,x)=>(p.operation==="max"?x.value>best.value:x.value<best.value)?x:best);
  if(p.operation==="rank"||p.operation==="rankChange"){const found=s.points.find(x=>x.period===sameEnd);if(!found)continue;point=found;if(p.operation==="rankChange"){start=s.points.find(x=>x.period===sameStart);end=found;if(!start||start.period===end.period)continue;}}
  if(p.operation==="change"||p.operation==="relativeChange"){start=first;end=last;if(start.period===end.period)continue;if(p.operation==="relativeChange"){if(start.value<=0)continue;computed=(end.value-start.value)/start.value*100;}}
  if(["mean","median","volatility","range"].includes(p.operation)){
   const values=s.points.map(v=>v.value).sort((a,b)=>a-b);
   const mean=values.reduce((a,b)=>a+b,0)/values.length;
   if(p.operation==="mean")computed=mean;
   if(p.operation==="median")computed=values.length%2?values[Math.floor(values.length/2)]:(values[values.length/2-1]+values[values.length/2])/2;
   if(p.operation==="volatility"){if(values.length<2)continue;computed=Math.sqrt(values.reduce((n,v)=>n+(v-mean)**2,0)/values.length);}
   if(p.operation==="range"){if(values.length<2)continue;computed=values.at(-1)!-values[0];}
   count=values.length;
  }
  rows.push({name:s.name,key:s.key,period:point.period,value:computed??(start&&end?end.value-start.value:point.value),source:point.source,...(start&&end?{start,end}:{}),...(count!=null?{count}:{}),...(computed!==undefined?{computed:true}:{})});
 }
 if(ranking){rows.sort((a,b)=>p.sort==="asc"?a.value-b.value:b.value-a.value);rows=rows.slice(0,10);series=series.filter(s=>rows.some(r=>r.key===s.key));}
 const calendar=historicalPeriods(series.map(s=>Object.fromEntries(s.points.map(v=>[v.period,v.value]))),p.frequency);
 return {plan:p,series,rows,calendar,comparisonPeriod:sameEnd,missing,external:external?.retrievedAt,firstObserved:p.operation==="threshold",observations:series.reduce((n,s)=>n+s.points.length,0)};
}
export function resultCsv(result:AnalysisResult){
 const quote=(s:string)=>'"'+s.replaceAll('"','""')+'"';
 return ["country,metric,period,value,unit,source,url",...result.series.flatMap(s=>s.points.map(p=>[s.key,result.plan.metric,p.period,String(p.value),METRICS[result.plan.metric].unit,p.source.name,p.source.url].map(quote).join(",")))].join("\n")+"\n";
}
