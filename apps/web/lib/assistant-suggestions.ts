import type {Lang,Plan} from "./assistant-contract";
import type {TradeBreakdownResult} from "./assistant-trade";
import type {AnalysisResult} from "./assistant-engine";

export function suggestedQuestions(lang:Lang,plan?:Plan,result?:AnalysisResult,breakdown?:TradeBreakdownResult):string[]{
 const triple=(es:string,en:string,zh:string)=>({es,en,zh})[lang];
 if(breakdown?.years.length){
  const earlier=breakdown.commonYears.find(y=>y!==breakdown.defaultYear)??breakdown.years.find(y=>y!==breakdown.defaultYear);
  return [triple("¿Qué categorías tienen más peso?","Which categories have the largest shares?","哪些类别占比最大？"),
   triple("Muestra la evolución por categoría","Show the history by category","显示各类别的历史变化"),
   ...(earlier?[triple("¿Y en "+earlier+"?","What about "+earlier+"? ",earlier+"年呢？")]:[])];
 }
 if(!plan)return [triple("Compara el desempleo de España y Alemania desde 2015","Compare unemployment in Spain and Germany since 2015","比较西班牙和德国2015年以来的失业率"),triple("¿Cómo han evolucionado las exportaciones de China y EE. UU.?","How have exports of China and the United States evolved?","中国和美国出口如何变化？")];
 const trade=["exports","imports","tradeBoth","tradeBalance","balanceValue"].includes(plan.metric);
 const analysis=triple("¿Qué conclusiones puedes sacar de estos datos?","What conclusions can you draw from these data?","这些数据有哪些结论？");
 const average=triple("¿Cuál fue la media del periodo?","What was the average over the period?","这一时期的平均值是多少？");
 const why=triple("¿Qué factores podrían explicar esta evolución?","What factors might explain this trend?","哪些因素可能解释这一变化？");
 if(trade)return [triple("¿Cómo se desglosan las exportaciones e importaciones por categorías?","How are exports and imports broken down by category?","进出口按类别如何划分？"),analysis,why];
 return [analysis,result&&result.observations>1?average:triple("Muestra la evolución desde 2005","Show the history since 2005","显示2005年以来的变化"),why];
}
export function isCausalQuestion(q:string){return /por qu[eé]|causas?|razones?|factores|explicar|why|causes?|factors|explain this|为什么|原因|因素/i.test(q);}
export function causalHypotheses(metric:string,lang:Lang):string{
 const es:Record<string,string>={unemployment:"Contrasta crecimiento del PIB, participación laboral y cambios sectoriales. Una caída del paro también puede reflejar menor población activa.",cpi:"Contrasta energía y alimentos, demanda interna, tipos de cambio y política monetaria. El IPC subyacente ayuda a separar componentes volátiles.",publicDebt:"Contrasta saldo fiscal, costes de financiación y crecimiento del PIB nominal. La ratio puede caer aunque aumente la deuda en moneda.",gdp:"Contrasta consumo, inversión, comercio exterior y producción industrial.",exports:"Contrasta demanda de socios comerciales, tipo de cambio, precios y composición de productos.",imports:"Contrasta demanda interna, precios de energía, tipo de cambio y composición de productos."};
 const en:Record<string,string>={unemployment:"Check GDP growth, labour participation and sector changes. Lower unemployment may also reflect a smaller labour force.",cpi:"Check energy and food, domestic demand, exchange rates and monetary policy; core inflation helps distinguish volatile components.",publicDebt:"Check fiscal balance, financing costs and nominal GDP growth; the debt ratio can fall while nominal debt rises.",gdp:"Check consumption, investment, external trade and industrial production.",exports:"Check partner demand, exchange rates, prices and product mix.",imports:"Check domestic demand, energy prices, exchange rates and product mix."};
 const zh:Record<string,string>={unemployment:"核对GDP增长、劳动参与率及行业变化。失业率下降也可能反映劳动力减少。",cpi:"核对能源、食品、国内需求、汇率和货币政策。核心通胀有助于排除波动因素。",publicDebt:"核对财政余额、融资成本与名义GDP增长。债务名义值上升时债务率仍可能下降。",gdp:"核对消费、投资、外贸与工业生产。",exports:"核对伙伴国需求、汇率、价格和商品构成。",imports:"核对国内需求、能源价格、汇率和商品构成。"};
 const key=metric==="tradeBoth"||metric==="tradeBalance"?"exports":metric==="cpiCore"?"cpi":metric;
 return lang==="es"?"Hipótesis por contrastar (no causas demostradas): "+(es[key]??"Contrasta otros indicadores, cambios de política, contexto internacional y posibles cambios metodológicos.")+" Una serie por sí sola no identifica causalidad.":lang==="en"?"Hypotheses to test (not established causes): "+(en[key]??"Check other indicators, policy changes, international context and methodology.")+" A single series cannot establish causation.":"待验证的假设（并非已证实的因果关系）："+(zh[key]??"核对其他指标、政策变化、国际背景与统计方法。")+" 单一序列不能证明因果关系。";
}
