"use client";
import { useState } from "react";
import { categories, stockIndices, officialMetricDefs } from "@/lib/demo-data";
import { ChartNoAxesCombined } from "lucide-react";
import { SourceInfo } from "./source-info";
import { CountryPicker } from "./country-picker";
import { ComparisonTable } from "./comparison-table";
import { ComparisonValueBar } from "./comparison-value-bar";
import { ComparisonHistory, countryColors, rowSource, type ComparisonRow as Row } from "./comparison-history";
import { fxRateSeries, globalSeriesAt, latestOf, usdToBaseFactor, type CountryRow, type Dataset } from "@/lib/dataset";
import { formatMoney, formatPeriod, formatValue } from "@/lib/analytics";
import { createT, numberLocale, type Lang } from "@/lib/i18n";
import { addCountry, compareObservations, comparisonSignColor, countryDisplayName, COMPARE_LIMIT } from "@/lib/comparison";
import { Flag } from "./flag";


const phrases={
 es:{title:"Comparativa",add:"Añadir país",remove:"Quitar",latest:"Último dato por país",common:"Último periodo común",clear:"Limpiar",indicator:"Indicador",empty:"Selecciona hasta cinco países para comparar sus economías.",missing:"Sin datos",context:"Contexto mundial y monetario",est:"FMI: estimaciones y previsiones posibles",actual:"Comercio anual observado (bienes y servicios)",products:"Comercio de bienes por categoría",exports:"Exportaciones",imports:"Importaciones",difference:"Balanza comercial",currency:"Divisa",index:"Índice bursátil (puntos; no rendimientos)",note:"Pasa el cursor por el icono de información para consultar la fuente. Las fechas pueden diferir; no interpretes valores mayores como mejores. Los datos del FMI pueden incluir estimaciones y previsiones.",trade:"Comtrade: valores publicados para su año, sin extrapolación."},
 en:{title:"Compare",add:"Add country",remove:"Remove",latest:"Latest by country",common:"Latest common period",clear:"Clear",indicator:"Indicator",empty:"Select up to five countries to compare their economies.",missing:"No data",context:"Global and monetary context",est:"IMF: possible estimates and forecasts",actual:"Observed annual trade (goods and services)",products:"Goods trade by category",exports:"Exports",imports:"Imports",difference:"Trade balance",currency:"Currency",index:"Stock index (points, not returns)",note:"Hover over the information icon to see the source. Dates may differ; higher is not necessarily better. IMF data may include estimates and forecasts.",trade:"Comtrade: published values in the reference year, without extrapolation."},
 zh:{title:"国家对比",add:"添加国家",remove:"移除",latest:"各国最新数据",common:"最新共同期间",clear:"清除",indicator:"指标",empty:"最多选择五个国家进行经济对比。",missing:"无数据",context:"全球及货币背景",est:"IMF：可能包含估计和预测",actual:"年度贸易实测数据（商品及服务）",products:"分类商品贸易",exports:"出口",imports:"进口",difference:"贸易差额",currency:"货币",index:"股票指数（点数，非收益率）",note:"将鼠标移到信息图标上查看来源。日期可能不同，数值越高不一定越好。IMF 数据可能包含估计和预测。",trade:"Comtrade：参照年度发布的数据，未经外推。"}
};
const wb="https://data.worldbank.org", oecd="https://data-explorer.oecd.org", imf="https://data.imf.org/datasets/WEO", comtrade="https://comtradeplus.un.org";
export function Comparison({data,lang,baseCurrency,selected,setSelected}:{data:Dataset;lang:Lang;baseCurrency:string;selected:string[];setSelected:(s:string[])=>void}){
 const t=phrases[lang], tr=createT(lang);
 const [common,setCommon]=useState(false),[historyMetric,setHistoryMetric]=useState("publicDebtA");
 const sourceLabel=lang==="es"?"Fuente":lang==="zh"?"来源":"Source";
 const signNote=lang==="es"?"Verde: positivo · Rojo: negativo · Gris: cero. Más oscuro = mayor magnitud en la fila, no un mejor o peor resultado.":lang==="zh"?"绿色：正值 · 红色：负值 · 灰色：零。颜色越深，同行绝对值越大，不代表好坏。":"Green: positive · Red: negative · Grey: zero. Darker = larger magnitude within the row, not better or worse.";
 const historyLabel=lang==="es"?"Ver evolución":lang==="zh"?"查看历史趋势":"View history";
 const countries=selected.map(code=>data.countries.find(c=>c.iso3===code)).filter((c):c is CountryRow=>!!c);

 const factor=usdToBaseFactor(data.global,baseCurrency), money=(n:number)=>factor==null?formatMoney(n,"USD"):formatMoney(n*factor,baseCurrency);
 const percent=(n:number)=>new Intl.NumberFormat(numberLocale(lang),{maximumFractionDigits:2}).format(n)+"%";
 const groups=categories.map(cat=>({key:cat.key,label:tr.cat(cat.key),rows:cat.tabs.flatMap(tab=>tab.metrics.flatMap(m=>{
   if(m.scope!=="country"||m.key==="exchangeRate"||m.key==="tradeBalance"||officialMetricDefs.some(d=>d.key===m.key))return [];
   return m.freqs.map(freq=>({key:m.key+freq,label:tr.mLabel(m.key)+(m.freqs.length>1?" · "+tr.freqShort(freq):""),source:freq==="A"?"World Bank":m.key==="riskPremium"||m.key==="countryRisk"?"OECD · Δ DEU":"OECD",url:freq==="A"?wb:oecd,freq,series:(c:CountryRow)=>c.series[m.key]?.[freq]??{},format:(n:number)=>m.key==="gdpPerCapita"?money(n):m.key==="publicDebt"?percent(n):formatValue(n,m.key)}));
 })) as Row[]}));
 const tradeRows:Row[]=(["exports","imports","balShare","expShare","impShare"] as const).map(key=>({key,label:key==="exports"?t.exports:key==="imports"?t.imports:key==="balShare"?t.difference+" (% GDP)":(key==="expShare"?t.exports:t.imports)+" (% GDP)",source:"World Bank WDI",url:wb,freq:"A",series:c=>Object.fromEntries(Object.entries(c.tradeAnnual??{}).map(([p,r])=>[p,r[key]])),format:key==="exports"||key==="imports"?money:percent}));
 const officialRows:Row[]=[
  {key:"euroUnemployment",label:tr.mLabel("unemployment")+" · Eurostat (15–74)",source:"Eurostat",url:"https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table",freq:"M",series:c=>c.official?.euroUnemployment??{},format:percent},
  ...(["imfGrowth","imfInflation","imfDebt","imfBalance"] as const).map((key,i):Row=>({key,label:[tr.mLabel("gdp"),tr.mLabel("cpi")+" · "+tr.freqShort("A"),tr.mLabel("publicDebt"),tr.mLabel("deficit")][i],source:"IMF WEO",url:imf,freq:"A",series:c=>c.official?.[key]??{},format:percent}))
 ];
 const products:Row[]=data.global.tradeCategories.flatMap(cat=>(["exports","imports"] as const).map(flow=>({key:cat.key+flow,label:tr.tradeCat(cat.key)+" · "+t[flow],source:"UN Comtrade",url:comtrade,freq:"A",series:(c:CountryRow)=>{const trade=c.trade;const v=trade?.[flow].categories[cat.key];return trade&&v!=null?{[trade.year]:v}:{}},format:money})));
 tradeRows.push({key:"balanceValue",label:t.difference,source:"World Bank WDI",url:wb,freq:"A",series:c=>Object.fromEntries(Object.entries(c.tradeAnnual??{}).map(([p,r])=>[p,r.exports-r.imports])),format:money});
 groups.find(g=>g.key==="labour")?.rows.push(officialRows[0]);
 groups.find(g=>g.key==="inflation")?.rows.push({key:"euroHicp",label:lang==="zh"?"调和消费者价格指数（同比）":lang==="en"?"Harmonised CPI (YoY)":"IPCA armonizado (interanual)",source:"Eurostat",url:"https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",freq:"M",series:c=>c.official?.euroHicp??{},format:percent});
 groups.find(g=>g.key==="trade")?.rows.push({key:"wbBalance",label:tr.mLabel("tradeBalance"),source:"World Bank",url:wb,freq:"A",series:c=>c.series.tradeBalance?.A??{},format:percent},{key:"fx",label:t.currency+" / "+baseCurrency,source:"ECB / Frankfurter",url:"https://frankfurter.dev",freq:"D",series:c=>c.currency?fxRateSeries(data.global,c.currency,baseCurrency):{},format:n=>new Intl.NumberFormat(numberLocale(lang),{maximumFractionDigits:4}).format(n)});
 groups.find(g=>g.key==="monetary")?.rows.push({key:"referenceRate",label:lang==="zh"?"货币区参考利率（美元/欧元）":lang==="en"?"Currency area reference rate (USD/EUR)":"Tipo de referencia del área monetaria (USD/EUR)",source:"Fed / ECB",url:"https://data.ecb.europa.eu",freq:"M",series:c=>c.iso3==="USA"?globalSeriesAt(data.global,"fedRate","M"):c.currency==="EUR"?globalSeriesAt(data.global,"ecbRate","M"):{},format:percent});
 groups.push({key:"annualTrade",label:t.actual,rows:tradeRows},{key:"imf",label:t.est,rows:officialRows.slice(1)},{key:"products",label:t.products,rows:products});
 const global=categories.flatMap(cat=>cat.tabs.flatMap(tab=>tab.metrics.filter(m=>m.globalKeys?.length).map(m=>({m,value:latestOf(globalSeriesAt(data.global,m.globalKeys![0],m.freqs[0]))}))));
 return <section className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6">
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-serif text-3xl text-stone-900">{t.title}</h1><p className="mt-2 max-w-3xl text-sm text-stone-500">{t.note}</p></div><div className="flex items-center gap-2"><select aria-label={t.latest} className="rounded border border-stone-300 bg-white p-2 text-sm" value={common?"common":"latest"} onChange={e=>setCommon(e.target.value==="common")}><option value="latest">{t.latest}</option><option value="common">{t.common}</option></select><button className="text-sm text-stone-600 underline" onClick={()=>setSelected([])}>{t.clear}</button></div></div>
  <div className="mb-6 flex flex-wrap gap-3 items-center">
   {countries.map((c,i)=><div key={c.iso3} className="flex items-center gap-3 rounded border border-stone-300 bg-white px-3 py-2" style={{borderBottomColor:countryColors[i],borderBottomWidth:3}}><Flag iso2={c.iso2} className="h-5 w-7 rounded-sm"/><span className="text-sm font-medium">{countryDisplayName(c,lang)}</span><button aria-label={t.remove+" "+countryDisplayName(c,lang)} className="ml-1 text-stone-500 hover:text-stone-900" onClick={()=>setSelected(selected.filter(x=>x!==c.iso3))}>×</button></div>)}
   {countries.length<COMPARE_LIMIT&&<CountryPicker countries={data.countries} selected={selected} onAdd={code=>setSelected(addCountry(selected,code))} lang={lang} label={t.add}/>}<span className="text-xs text-stone-500">{countries.length}/{COMPARE_LIMIT}</span>{countries.length>0&&<a href="#comparison-history" className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-[#234c3a] hover:underline"><ChartNoAxesCombined size={16}/>{historyLabel}</a>}
  </div>
  {!countries.length?<div className="rounded-md border border-stone-200 bg-white p-12 text-center text-stone-500">{t.empty}</div>:<>
   <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-stone-500"><span className="h-2 w-3 rounded-sm bg-gradient-to-r from-[#a1d2b1] to-[#156141]"/><span className="h-2 w-3 rounded-sm bg-gradient-to-r from-[#eeb2af] to-[#9f232a]"/><span>{signNote}</span></div>
   <ComparisonTable countries={countries} lang={lang} indicator={t.indicator}>
    {groups.filter(g=>g.rows.length).map(g=><tbody key={g.key}><tr><th colSpan={countries.length+1} className="border-y border-stone-200 bg-[#e8ebe4] px-4 py-3 text-left font-semibold text-[#234c3a]">{g.label}</th></tr>
      {g.rows.map(row=>{const values=compareObservations(countries.map(row.series),common);return <tr key={row.key} className="border-b border-stone-100 hover:bg-stone-50/50"><th scope="row" className="sticky left-0 z-[1] bg-white px-4 py-3 text-left font-normal"><div className="flex items-center justify-between gap-2"><span>{row.label}</span><button type="button" title={historyLabel} aria-label={historyLabel+" · "+row.label} className="shrink-0 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-[#234c3a]" onClick={()=>{setHistoryMetric(row.key);document.getElementById("comparison-history")?.scrollIntoView({behavior:"smooth",block:"start"})}}><ChartNoAxesCombined size={15}/></button></div></th>{values.map((v,i)=>{return <td key={countries[i].iso3} className="border-l border-stone-100 px-3 py-3 text-center">{v?<><div className="flex items-center justify-center gap-1"><span className="font-serif text-lg tabular-nums" style={{color:comparisonSignColor(v.value)}}>{row.format(v.value)}</span><SourceInfo {...rowSource(row,countries[i],v.date)} label={sourceLabel}/></div><div className="text-xs text-stone-500">{formatPeriod(v.date,row.freq)}</div><ComparisonValueBar values={values.map(x=>x?.value??null)} value={v.value}/></>:<span className="text-xs text-stone-400">{t.missing}</span>}</td>})}</tr>})}</tbody>)}
   </ComparisonTable><p className="mt-2 text-xs text-stone-500">{t.trade}</p>
   <ComparisonHistory groups={groups} countries={countries} lang={lang} metric={historyMetric} setMetric={setHistoryMetric} global={data.global} baseCurrency={baseCurrency}/>
   <div className="mt-6 rounded-md border border-stone-200 bg-white p-4"><h2 className="mb-4 font-serif text-xl">{t.index}</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{countries.map(c=><div key={c.iso3}><b className="flex items-center gap-2"><Flag iso2={c.iso2} className="h-4 w-6 rounded-sm"/>{countryDisplayName(c,lang)}</b>{!stockIndices.some(i=>i.flag===c.iso2)&&<p className="text-sm text-stone-500">{t.missing}</p>}{stockIndices.filter(i=>i.flag===c.iso2).map(i=>{const v=latestOf(data.global.indices[i.key]?.D??{});return <p key={i.key} className="text-sm text-stone-600">{i.short}: {v?new Intl.NumberFormat(numberLocale(lang)).format(v.value)+" · "+v.date:t.missing}</p>})}</div>)}</div></div>
  </>}
  <div className="mt-6 rounded-md border border-stone-200 bg-white p-4"><h2 className="mb-4 font-serif text-xl">{t.context}</h2><div className="grid gap-4 grid-cols-2 md:grid-cols-4">{global.map(({m,value})=><div key={m.key}><span className="text-xs text-stone-500">{tr.mLabel(m.key)}</span><div className="font-serif text-lg">{value?formatValue(value.value,m.key):t.missing}</div><span className="text-xs text-stone-500">{value?formatPeriod(value.date,m.freqs[0]):""}</span></div>)}</div></div>
 </section>;
}
