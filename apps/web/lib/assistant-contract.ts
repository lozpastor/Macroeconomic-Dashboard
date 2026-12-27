// Shared allowlist. The model may suggest a query, never supply numerical results.
export type Freq = "A"|"Q"|"M"|"D";
export type Lang = "es"|"en"|"zh";
type Definition = { label:Record<Lang,string>; unit:string; freqs:Freq[]; kind:"country"|"global"|"trade"|"external"|"fx"|"index"|"product"; external?:string; globalKey?:string };
const def=(es:string,en:string,zh:string,unit:string,freqs:Freq[],kind:Definition["kind"]="country",extra:Partial<Definition>={}):Definition=>({label:{es,en,zh},unit,freqs,kind,...extra});
export const METRICS:Record<string,Definition>={
 gdp:def("Crecimiento del PIB real","Real GDP growth","实际GDP增长","%",["A","Q"]),
 gdpPerCapita:def("PIB per cápita","GDP per capita","人均GDP","USD",["A"]),
 industrial:def("Producción industrial (variación interanual)","Industrial production (YoY)","工业生产同比","%",["M"]),
 retail:def("Ventas minoristas (variación interanual)","Retail sales (YoY)","零售同比","%",["M"]),
 cpi:def("IPC general (variación interanual / media anual)","Headline inflation (YoY / annual average)","总体通胀","%",["M","A"]),
 cpiCore:def("IPC subyacente","Core inflation","核心通胀","%",["M"]),
 unemployment:def("Tasa de desempleo armonizada","Harmonised unemployment rate","协调失业率","%",["M"]),
 cci:def("Confianza del consumidor","Consumer confidence","消费者信心","index",["M"]),
 publicDebt:def("Deuda del gobierno general","General government gross debt","政府总债务","% GDP",["A","Q"]),
 deficit:def("Saldo del gobierno general","General government balance","政府财政余额","% GDP",["A"]),
 bondYield:def("Rendimiento del bono a 10 años","10-year bond yield","十年期国债收益率","%",["M"]),
 riskPremium:def("Prima de riesgo frente a Alemania","Bond spread vs Germany","相对德国利差","pp",["M"]),
 countryRisk:def("Riesgo país frente a Alemania","Country spread vs Germany","国家利差","pp",["M"]),
 exports:def("Exportaciones de bienes y servicios","Goods and services exports","货物与服务出口","USD",["A"],"trade"),
 tradeBoth:def("Exportaciones e importaciones","Exports and imports","出口与进口","USD",["A"],"trade"),
 imports:def("Importaciones de bienes y servicios","Goods and services imports","货物与服务进口","USD",["A"],"trade"),
 balanceValue:def("Balanza comercial (valor)","Trade balance (value)","贸易差额","USD",["A"],"trade"),
 tradeBalance:def("Balanza comercial (% PIB)","Trade balance (% GDP)","贸易差额占GDP","% GDP",["A"],"trade"),
 expShare:def("Exportaciones (% PIB)","Exports (% GDP)","出口占GDP","% GDP",["A"],"trade"),
 impShare:def("Importaciones (% PIB)","Imports (% GDP)","进口占GDP","% GDP",["A"],"trade"),
 fedRate:def("Tipo de interés de la Fed","Federal funds rate","美联储利率","%",["M"],"global",{globalKey:"fedRate"}),
 ecbRate:def("Tipo de interés del BCE","ECB policy rate","欧洲央行利率","%",["M"],"global",{globalKey:"ecbRate"}),
 oilBrent:def("Petróleo Brent","Brent crude oil","布伦特原油","USD/bbl",["D"],"global",{globalKey:"bpiOil.brent"}),
 oilWti:def("Petróleo WTI","WTI crude oil","WTI原油","USD/bbl",["D"],"global",{globalKey:"bpiOil.wti"}),
 exchangeRate:def("Tipo de cambio (moneda por USD)","Exchange rate (currency per USD)","每美元本币汇率","FX",["D"],"fx"),
 employmentRate:def("Tasa de empleo (15+, estimación nacional)","Employment-to-population ratio (15+, national estimate)","就业人口比例（15岁以上，国家估计）","%",["A"],"external",{external:"SL.EMP.TOTL.SP.NE.ZS"}),
 unemploymentAnnual:def("Desempleo anual (estimación nacional)","Annual unemployment (national estimate)","年度失业率（国家估计）","%",["A"],"external",{external:"SL.UEM.TOTL.NE.ZS"}),
 population:def("Población total","Total population","总人口","people",["A"],"external",{external:"SP.POP.TOTL"}),
 nominalGDP:def("PIB nominal","Nominal GDP","名义GDP","USD",["A"],"external",{external:"NY.GDP.MKTP.CD"}),
 lifeExpectancy:def("Esperanza de vida","Life expectancy","预期寿命","years",["A"],"external",{external:"SP.DYN.LE00.IN"}),
};
for(const [key,es,en,zh] of [["food","Alimentación","Food","食品"],["minerals","Minerales","Minerals","矿产"],["chemicals","Químicos","Chemicals","化工"],["plastics","Plásticos","Plastics","塑料"],["machinery","Maquinaria","Machinery","机械"],["transport","Transporte","Transport","运输"],["fuels","Combustibles","Fuels","燃料"],["wood","Madera","Wood","木材"],["textiles","Textiles","Textiles","纺织"],["preciousMetals","Metales preciosos","Precious metals","贵金属"],["instruments","Instrumentos","Instruments","仪器"],["other","Otros","Other","其他"]]){
 for(const flow of ["exports","imports"])METRICS[key+"_"+flow]=def((flow==="exports"?"Exportaciones":"Importaciones")+" · "+es,(flow==="exports"?"Exports":"Imports")+" · "+en,(flow==="exports"?"出口":"进口")+" · "+zh,"USD",["A"],"product");
}
for(const [key,label] of [["sp500","S&P 500"],["nasdaq","Nasdaq 100"],["dowjones","Dow Jones"],["stoxx50","Euro Stoxx 50"],["ftse100","FTSE 100"],["dax","DAX"],["cac40","CAC 40"],["ibex35","IBEX 35"],["ftsemib","FTSE MIB"],["nikkei","Nikkei 225"],["hangseng","Hang Seng"],["shanghai","Shanghai Composite"],["sensex","BSE Sensex"],["bovespa","Bovespa"],["tsx","S&P/TSX"],["asx200","ASX 200"],["kospi","KOSPI"]])METRICS[key]=def(label,label,label,"index",["D"],"index",{globalKey:"indices."+key});
export const OPERATIONS=["series","latest","threshold","min","max","change","rank","rankChange","mean","median","volatility","range","relativeChange","thresholdCount","tradeBreakdown","tradeFlows","explain","clarify"] as const;
export type Operation=typeof OPERATIONS[number];
export type Plan={operation:Operation;metric:string;countries:string[];frequency:Freq;from:string;to:string;operator:">"|">="|"<"|"<=";threshold:number|null;scope:string;sort:"asc"|"desc";chart:"line"|"bar";message:string};
export type Context={metric:string;frequency:Freq;countries:string[];period:string;lang:Lang;lastPlan?:Plan};
export type Source={name:string;url:string};
export type Point={period:string;value:number;source:Source};
export type ResultSeries={key:string;name:string;points:Point[]};
export type ExternalResult={series:ResultSeries[];retrievedAt:string};
export const SCOPES=["","Africa","North America","South America","Asia","Europe","Oceania"];
export const PLAN_SCHEMA={type:"object",properties:{
 operation:{type:"string",enum:OPERATIONS},metric:{type:"string",enum:["",...Object.keys(METRICS)]},countries:{type:"array",items:{type:"string"},maxItems:5},
 frequency:{type:"string",enum:["A","Q","M","D"]},from:{type:"string"},to:{type:"string"},
 operator:{type:"string",enum:[">",">=","<","<="]},threshold:{type:["number","null"]},scope:{type:"string",enum:SCOPES},sort:{type:"string",enum:["asc","desc"]},chart:{type:"string",enum:["line","bar"]},message:{type:"string"}
},required:["operation","metric","countries","frequency","from","to","operator","threshold","scope","sort","chart","message"],additionalProperties:false};
const isPeriod=(v:unknown):v is string=>typeof v==="string"&&(v===""||/^20\d\d(?:-Q[1-4]|-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(v));
export function validatePlan(value:unknown):Plan|null{
 if(!value||typeof value!=="object")return null;
 const p=value as Plan;
 if(!OPERATIONS.includes(p.operation)||typeof p.metric!=="string"||!Array.isArray(p.countries)||p.countries.length>5||!p.countries.every(c=>typeof c==="string"&&/^[A-Z]{3}$/.test(c)))return null;
 if(!["A","Q","M","D"].includes(p.frequency)||!isPeriod(p.from)||!isPeriod(p.to)||!SCOPES.includes(p.scope)||!["asc","desc"].includes(p.sort)||!["line","bar"].includes(p.chart)||!["<","<=",">",">="].includes(p.operator)||!(p.threshold===null||typeof p.threshold==="number"&&Number.isFinite(p.threshold))||typeof p.message!=="string"||p.message.length>1000)return null;
 if(!["explain","clarify"].includes(p.operation)){
  if(!Object.hasOwn(METRICS,p.metric)||!METRICS[p.metric].freqs.includes(p.frequency)||["threshold","thresholdCount"].includes(p.operation)&&p.threshold===null)return null;
  if(METRICS[p.metric].kind==="external"&&p.countries.length===0)return null;
  if(p.operation==="tradeBreakdown"&&(!["exports","imports","tradeBoth"].includes(p.metric)&&METRICS[p.metric].kind!=="product"||p.frequency!=="A"||!p.countries.length))return null;
  if(p.operation==="tradeFlows"&&(p.metric!=="tradeBoth"||p.frequency!=="A"||!p.countries.length))return null;
  if(p.metric==="tradeBoth"&&!["tradeBreakdown","tradeFlows"].includes(p.operation))return null;
  if(p.from&&p.to&&p.from.slice(0,Math.min(p.from.length,p.to.length))>p.to.slice(0,Math.min(p.from.length,p.to.length)))return null;
 }
 return {operation:p.operation,metric:p.metric,countries:[...new Set(p.countries)],frequency:p.frequency,from:p.from,to:p.to,operator:p.operator,threshold:p.threshold,scope:p.scope,sort:p.sort,chart:p.chart,message:p.message};
}
export function emptyPlan(overrides:Partial<Plan>={}):Plan{return {operation:"series",metric:"",countries:[],frequency:"A",from:"",to:"",operator:">",threshold:null,scope:"",sort:"desc",chart:"line",message:"",...overrides};}
