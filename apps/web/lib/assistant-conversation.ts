import {METRICS,validatePlan,type Context,type Lang,type Plan} from "./assistant-contract";
import {directPlan,mentionedMetric,matchedCountryCodes,countryEditKind} from "./assistant-engine";
import type {AnalysisResult} from "./assistant-engine";
import type {TradeBreakdownResult} from "./assistant-trade";
import type {InsightFact,InsightReport} from "./assistant-insights";
import type {Dataset} from "./dataset";

export type Message={role:"user"|"assistant";text?:string;result?:AnalysisResult;breakdown?:TradeBreakdownResult;flows?:AnalysisResult[];plan?:Plan;hypothesis?:string;insight?:{report:InsightReport;facts:InsightFact[]};mode?:"ai"|"direct"|"fallback"|"concept"};
export type Conversation={id:string;title:string;updatedAt:number;messages:Message[];focus:number|null};
export type Workspace={version:1;chats:Conversation[];activeId:string;width:number;historyOpen:boolean};
export const newConversation=(id:string,now=Date.now()):Conversation=>({id,title:"",updatedAt:now,messages:[],focus:null});
export const newWorkspace=(id:string):Workspace=>({version:1,chats:[newConversation(id)],activeId:id,width:740,historyOpen:true});
export function appendMessages(chat:Conversation,messages:Message[],now=Date.now()):Conversation{
 const first=messages.find(m=>m.role==="user")?.text?.trim();
 // Focus the latest successful data answer, not arbitrary text or clarification.
 let focus=chat.focus;
 for(let i=chat.messages.length;i<messages.length;i++)if(messagePlan(messages[i]))focus=i;
 if(focus!=null&&!messagePlan(messages[focus]))focus=null;
 return {...chat,messages,focus,title:chat.title||(first??"").slice(0,90),updatedAt:now};
}
export function messagePlan(m?:Message):Plan|undefined{
 if(!m)return undefined;
 const p=m.plan??m.breakdown?.plan??m.result?.plan??(m.flows?.length?{...m.flows[0].plan,metric:"tradeBoth",operation:"tradeFlows"}:undefined);
 return validatePlan(p)??undefined;
}
export function analysisEntries(messages:Message[]){
 return messages.flatMap((message,index)=>{const plan=messagePlan(message);return plan?[{index,message,plan}]:[]});
}
export type AnalysisEntry=ReturnType<typeof analysisEntries>[number];
export const focusedAnalysis=(chat:Conversation|undefined):AnalysisEntry|undefined=>{
 const entries=analysisEntries(chat?.messages??[]);return entries.find(e=>e.index===chat?.focus)??entries.at(-1);
};
const norm=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
export function isRecallRequest(question:string){return /\b(?:volvamos|volver|regresa|retoma|recupera|vuelve|return to|go back|resume|revisit|retake)\b|回到|回顾/.test(norm(question));}
export function chooseAnalysis(question:string,chat:Conversation|undefined):{entry?:AnalysisEntry;missing:boolean;explicit:boolean}{
 const entries=analysisEntries(chat?.messages??[]),s=norm(question),current=focusedAnalysis(chat);
 const ordinal=s.match(/\b(primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|first|second|third|fourth|fifth|penultimo|penultima|penultimate|ultimo|ultima|last)\s+(?:grafico|analisis|comparativa|chart|analysis|comparison)\b/);
 const numeric=s.match(/\b(?:grafico|analisis|comparativa|chart|analysis|comparison)\s+(\d{1,2})\b/);
 const ords:Record<string,number>={primer:0,primero:0,primera:0,first:0,segundo:1,segunda:1,second:1,tercer:2,tercero:2,tercera:2,third:2,cuarto:3,cuarta:3,fourth:3,quinto:4,quinta:4,fifth:4,penultimo:-2,penultima:-2,penultimate:-2,ultimo:-1,ultima:-1,last:-1};
 if(ordinal||numeric){const idx=ordinal?ords[ordinal[1]]:Number(numeric![1])-1;const entry=idx===undefined||numeric&&idx<0?undefined:entries.at(idx);return {entry,missing:!entry,explicit:true};}
 const recall=isRecallRequest(s),edit=countryEditKind(question)||/\b(?:sustituye|reemplaza|replace)\b/.test(s),metric=mentionedMetric(question);
 const reference=/\b(?:grafico anterior|analisis anterior|comparativa anterior|grafico de antes|analisis de antes|comparativa de antes|previous chart|previous analysis|previous comparison|earlier chart|earlier analysis|earlier comparison)\b|上一个|之前的/.test(s);
 if((recall||edit||reference)&&metric){
  const entry=[...entries].reverse().find(e=>e.plan.metric===metric||e.plan.metric==="tradeBoth"&&["exports","imports"].includes(metric));
  if(entry)return {entry,missing:false,explicit:true};
  if(recall||reference)return {missing:true,explicit:true};
 }
 if(edit&&/\b(?:comparativa|comparacion|comparison)\b/.test(s)&&current?.plan.countries.length===1&&current.index===entries.at(-1)?.index){
  const entry=[...entries].reverse().find(e=>e.plan.countries.length>1);
  if(entry)return {entry,missing:false,explicit:true};
 }
 if(recall&&!current)return {missing:true,explicit:true};
 return {entry:current,missing:false,explicit:recall||reference};
}
export type CountryEdit={kind:"none"}|{kind:"plan";plan:Plan;added:string[];removed:string[]}|{kind:"missingBase"|"unknownCountry"|"tooMany"|"empty"|"notApplicable"|"invalid"};
/** Treat edits as patches to the previous verified plan, not as fresh AI queries. */
export function editCountryPlan(question:string,base:Plan|undefined,context:Context,data:Dataset):CountryEdit{
 const s=norm(question),requested=matchedCountryCodes(question,context,data);
 const implicit=!!base&&requested.length>0&&!mentionedMetric(question)&&!/\b20\d\d\b/.test(s)&&(/\b(?:tambien|also|as well|a la comparativa|to the comparison)\b|也加入/.test(s)||base.countries.length>1&&/^[¿¡\s]*(?:y|and)\s+/.test(s));
 const replacement=s.match(/\b(?:sustituye|reemplaza|replace)\s+(.+?)\s+(?:por|with)\s+(.+)/);
 const kind=countryEditKind(question)??(implicit||replacement?"add":null);if(!kind)return {kind:"none"};
 if(!base||!base.countries.length)return {kind:"missingBase"};
 if(["global","index"].includes(METRICS[base.metric]?.kind))return {kind:"notApplicable"};
 if(!requested.length)return {kind:"unknownCountry"};
 let countries:string[];
 if(replacement){
  const remove=matchedCountryCodes(replacement[1],context,data),add=matchedCountryCodes(replacement[2],context,data);
  if(!remove.length||!add.length)return {kind:"unknownCountry"};
  if(!remove.every(c=>base.countries.includes(c)))return {kind:"invalid"};
  countries=[...new Set([...base.countries.filter(c=>!remove.includes(c)),...add])];
 }else{
  const parts=s.split(/\s+(?:y|and)\s+(?=(?:anade|agrega|incluye|incorpora|quita|elimina|excluye|retira|add|include|remove|exclude)\b)/);
  if(parts.length>1){
   countries=[...base.countries];
   for(const part of parts){const action=countryEditKind(part),found=matchedCountryCodes(part,context,data);if(!action||!found.length)return {kind:"unknownCountry"};countries=action==="add"?[...new Set([...countries,...found])]:countries.filter(c=>!found.includes(c));}
  }else countries=kind==="add"?[...new Set([...base.countries,...requested])]:base.countries.filter(c=>!requested.includes(c));
 }
 if(countries.length>5)return {kind:"tooMany"};
 if(!countries.length)return {kind:"empty"};
 // Only reparse when the user explicitly changes period or frequency. A pure
 // edit preserves operation, interval, unit, threshold, chart style and flow.
 const hasDates=/\b20\d\d\b|20\d\d-Q[1-4]/i.test(s);
 const hasFrequency=/\b(?:mensual|trimestral|anual|monthly|quarterly|annual)\b|月度|季度|年度/.test(s);
 const parsed=hasDates||hasFrequency?directPlan(question,{...context,lastPlan:base.metric==="tradeBoth"?{...base,metric:"exports",operation:"series"}:base},data):undefined;
 if((hasDates||hasFrequency)&&!parsed)return {kind:"invalid"};
 if(hasFrequency&&base.frequency==="A"&&["tradeBreakdown","tradeFlows"].includes(base.operation)&&/mensual|trimestral|monthly|quarterly|月度|季度/.test(s))return {kind:"invalid"};
 let next=validatePlan({...base,countries,scope:"",...(hasDates?{from:parsed!.from,to:parsed!.to}:{}),...(hasFrequency?{frequency:parsed!.frequency}:{}),message:""});
 // For a combined request, apply explicit metric/visual changes after the country
 // mutation without asking the model to recreate the comparison.
 if(next&&/\b(?:cambia a|cambia el indicador|ahora con|switch to|change to)\b/.test(s)){
  const patch=editAnalysisPlan(question,next);if(patch.kind==="plan")next=patch.plan;else if(patch.kind==="invalid")return patch;
 }
 return next?{kind:"plan",plan:next,added:countries.filter(c=>!base.countries.includes(c)),removed:base.countries.filter(c=>!countries.includes(c))}:{kind:"invalid"};
}
export function editAnalysisPlan(question:string,base:Plan|undefined,context?:Context,data?:Dataset):CountryEdit{
 if(!base||context&&data&&matchedCountryCodes(question,context,data).length)return {kind:"none"};
 const s=norm(question).trim().replace(/^[¿¡]+/,"");
 const requestedMetric=mentionedMetric(question);
 const changeMetric=!!requestedMetric&&/\b(?:cambia|cambiar|sustituye|en vez de|ahora con|ahora usa|switch to|change to|instead use)\b|改为|换成/.test(s);
 const chart=/\b(?:en barras|de barras|bar chart|as bars)\b|柱状图/.test(s)?"bar":/\b(?:en lineas|de lineas|line chart|as lines)\b|折线图/.test(s)?"line":undefined;
 const dates=[...s.matchAll(/\b(20\d\d(?:-(?:0[1-9]|1[0-2])(?:-\d\d)?|-q[1-4])?)\b/g)].map(m=>m[1].toUpperCase());
 const period=dates.length>0&&(/^(?:y\s+)?(?:en|desde|hasta|entre|from|since|until|in|between)\b/.test(s)||/\b(?:amplia|acorta|extiende|cambia el periodo|cambia las fechas|mismo grafico|mismo analisis|misma comparativa|extend|shorten|same chart|same analysis|same comparison)\b/.test(s));
 const freq=/\b(?:mensual|monthly)\b|月度/.test(s)?"M":/\b(?:trimestral|quarterly)\b|季度/.test(s)?"Q":/\b(?:anual|annual)\b|年度/.test(s)?"A":undefined;
 const frequency=!!freq&&/\b(?:cambia|cambiar|hazlo|ponlo|frecuencia|ahora|change|make it|frequency)\b|改为|频率/.test(s);
 if(!changeMetric&&!chart&&!period&&!frequency)return {kind:"none"};
 // Keep explicit factual questions with new countries in the ordinary parser.
 if(!changeMetric&&!period&&!frequency&&chart&&requestedMetric)return {kind:"none"};
 const metric=changeMetric?requestedMetric!:base.metric;const def=METRICS[metric];
 if(!def)return {kind:"invalid"};
 const nextFrequency=frequency?freq!:def.freqs.includes(base.frequency)?base.frequency:def.freqs[0];
 if(!def.freqs.includes(nextFrequency))return {kind:"invalid"};
 let from=base.from,to=base.to;
 if(period){
  if(dates.length>2)return {kind:"invalid"};
  if(dates.length===2){from=dates[0];to=dates[1];}
  else if(/\b(?:hasta|until|through)\b/.test(s)){to=dates[0];}
  else if(/\b(?:desde|from|since)\b/.test(s)){from=dates[0];}
  else{from=dates[0];to=dates[0];}
 }
 const changed=metric!==base.metric;
 // A different metric cannot inherit a threshold in a different unit or product breakdown.
 const op=changed?"series":base.operation;
 if(nextFrequency==="A"){from=from.slice(0,4);to=to.slice(0,4);}
 const plan=validatePlan({...base,metric,frequency:nextFrequency,operation:op,from,to,chart:chart??base.chart,...(changed?{threshold:null,scope:""}:{}),message:""});
 return plan?{kind:"plan",plan,added:[],removed:[]}:{kind:"invalid"};
}

/** Bounded, compact conversation context for the remote planner, never raw series. */
export function plannerHistory(messages:Message[],active:AnalysisEntry|undefined){
 const entries=analysisEntries(messages);const analyses=entries.map((e,i)=>({index:i+1,plan:e.plan})).slice(-6);
 const recent=messages.slice(-8).filter(m=>m.text).map(m=>({role:m.role,text:m.text!.slice(0,350)}));
 return {analyses,recent,activeIndex:active?entries.findIndex(e=>e.index===active.index)+1:undefined};
}
export const clampPanelWidth=(requested:number,viewport:number)=>Math.round(Math.max(Math.min(390,viewport),Math.min(requested,viewport)));
export function displayChatTitle(chat:Conversation,lang:Lang){return chat.title||({es:"Nueva conversación",en:"New conversation",zh:"新对话"})[lang];}
